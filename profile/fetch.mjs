// Fetches public GitHub numbers for the profile cards into profile/data/github.json.
// Needs GITHUB_TOKEN. Without it, prints a note and exits 0 so render.mjs falls back to sample data.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, "config.json"), "utf8"));
const login = config.login;
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log("GITHUB_TOKEN is not set: skipping fetch. render.mjs will use sample data.");
  process.exit(0);
}

async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-cards",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GitHub GraphQL: ${JSON.stringify(json.errors)}`);
  return json.data;
}

// 1. Profile totals and the last-year contribution calendar.
const base = await gql(
  `query($login: String!) {
    user(login: $login) {
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        contributionYears
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`,
  { login },
);
const user = base.user;
const cc = user.contributionsCollection;

// 2. Commits across every contribution year.
let commits = 0;
for (const year of cc.contributionYears) {
  const d = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) { totalCommitContributions }
      }
    }`,
    { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
  );
  commits += d.user.contributionsCollection.totalCommitContributions;
}

// 3. Public, non-fork repositories he owns: count, stars, language sizes.
let repos = 0;
let stars = 0;
const langSizes = {};
let after = null;
for (;;) {
  const d = await gql(
    `query($login: String!, $after: String) {
      user(login: $login) {
        repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            stargazerCount
            languages(first: 30) { edges { size node { name } } }
          }
        }
      }
    }`,
    { login, after },
  );
  const page = d.user.repositories;
  repos = page.totalCount;
  for (const r of page.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) langSizes[e.node.name] = (langSizes[e.node.name] ?? 0) + e.size;
  }
  if (!page.pageInfo.hasNextPage) break;
  after = page.pageInfo.endCursor;
}

// 4. Primary language of each featured project's repository.
const projects = {};
for (const p of config.projects) {
  if (!p.repo) continue;
  const [owner, name] = p.repo.split("/");
  try {
    const d = await gql(
      `query($owner: String!, $name: String!) {
        repository(owner: $owner, name: $name) { primaryLanguage { name } }
      }`,
      { owner, name },
    );
    projects[p.repo] = { language: d.repository?.primaryLanguage?.name ?? null };
  } catch (err) {
    console.warn(`Could not read ${p.repo}: ${err.message}`);
  }
}

const calendar = cc.contributionCalendar.weeks.flatMap((w) =>
  w.contributionDays.map((day) => ({ date: day.date, count: day.contributionCount })),
);

const out = {
  login,
  totals: {
    commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos,
    followers: user.followers.totalCount,
    contributionsLastYear: cc.contributionCalendar.totalContributions,
  },
  languages: Object.entries(langSizes)
    .map(([name, size]) => ({ name, size }))
    .sort((a, b) => b.size - a.size),
  calendar,
  projects,
};

await mkdir(path.join(here, "data"), { recursive: true });
await writeFile(path.join(here, "data", "github.json"), JSON.stringify(out, null, 2) + "\n");
console.log(
  `Saved profile/data/github.json: ${commits} commits, ${out.totals.pullRequests} PRs, ` +
    `${out.totals.issues} issues, ${stars} stars, ${repos} repos, ${calendar.length} calendar days.`,
);
