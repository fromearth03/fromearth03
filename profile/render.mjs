// Renders every profile card in light and dark into profile/cards/ and writes README.md.
// Uses profile/data/github.json from fetch.mjs. Without it, cards that need numbers use
// sample data and say so with a "Sample data" label.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { faceGrid } from "./lib/face.mjs";
import { icon } from "./lib/icons.mjs";
import {
  THEMES, Delays, card, sq, emptySq, heading, esc, fmt, rng, shortHash, textWidth, wrap, loadFonts, loopKeyframes,
} from "./lib/svg.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const cfg = JSON.parse(await readFile(path.join(here, "config.json"), "utf8"));
await loadFonts(path.join(here, "fonts"));

let data;
let sample = false;
try {
  data = JSON.parse(await readFile(path.join(here, "data", "github.json"), "utf8"));
} catch {
  data = sampleData();
  sample = true;
  console.log("No profile/data/github.json: using sample data (cards are labelled).");
}

const FULL = 1280;
const HALF = 630;

// ---------- data helpers ----------

function sampleData() {
  const r = rng(7);
  const end = Date.UTC(2026, 0, 3); // fixed date keeps sample output stable
  const calendar = [];
  for (let i = 370; i >= 0; i--) {
    const d = new Date(end - i * 86400000);
    const busy = r() < 0.6;
    calendar.push({ date: d.toISOString().slice(0, 10), count: busy ? Math.floor(r() * 12) + 1 : 0 });
  }
  return {
    totals: { commits: 1000, pullRequests: 40, issues: 10, stars: 10, repos: 20, followers: 0,
      contributionsLastYear: calendar.reduce((s, d) => s + d.count, 0) },
    languages: [
      { name: "Sample A", size: 40 }, { name: "Sample B", size: 25 }, { name: "Sample C", size: 15 },
      { name: "Sample D", size: 10 }, { name: "Sample E", size: 6 }, { name: "Sample F", size: 4 },
    ],
    calendar,
    projects: {},
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};

function streaks(cal) {
  let longest = { len: 0, start: -1, end: -1 };
  let run = 0;
  cal.forEach((d, i) => {
    run = d.count > 0 ? run + 1 : 0;
    if (run > longest.len) longest = { len: run, start: i - run + 1, end: i };
  });
  // Today still at zero does not break the current streak yet.
  let end = cal.length - 1;
  if (end >= 0 && cal[end].count === 0) end--;
  let i = end;
  while (i >= 0 && cal[i].count > 0) i--;
  const current = { len: end - i, start: i + 1, end };
  return { longest, current };
}

// ---------- header ----------

const FONT5x7 = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
};

const face = await faceGrid(path.join(here, cfg.photo.file), {
  crop: cfg.photo.crop,
  size: cfg.photo.grid,
  levels: cfg.photo.levels,
  median: cfg.photo.median,
  blur: cfg.photo.blur,
});

async function headerCard(theme) {
  const t = THEMES[theme];
  const P = 15;
  const clearAt = P - 2.9;
  const D = new Delays(0.02);
  const r = rng(2026);
  const H = 420;
  let body = "";

  // Portrait: one small square per grid cell, all the same size, on whole pixels with a 1 px gap,
  // in the same 15 greys as the portfolio site. It ripples in from the centre.
  const N = cfg.photo.grid;
  const fp = cfg.photo.pitch;
  const cell = fp - 1;
  const area = N * fp;
  const fx = 40;
  const fy = 30 + Math.floor((360 - area) / 2);
  const DA = new Delays(0.02, { prop: "--a", prefix: "a" });
  const fr = rng(64);
  const mid = (N - 1) / 2;
  const maxDist = Math.hypot(mid, mid);

  // An invisible "cursor" drifts slowly across the face once per loop, during the hold.
  // Like the site: each square has its own reach, weight and a small wobble in direction,
  // so the gap it leaves is ragged, not a circle. Squares drift off, then ease home.
  const PUSH_START = 5.6;
  const PUSH_DUR = 4.0;
  const REACH = N * (12 / 100); // about 12 squares on the site's 100-wide grid, scaled to this grid
  const MAX_PUSH = 1.1; // squares: small, so the face ripples but never opens a hole
  const pathAt = (u) => ({ x: -0.1 * N + 1.2 * N * u, y: N * (0.5 + 0.13 * Math.sin(u * Math.PI * 2 + 0.6)) });
  const samples = Array.from({ length: 301 }, (_, i) => ({ u: i / 300, ...pathAt(i / 300) }));

  const byLevel = Array.from({ length: 16 }, () => []);
  face.forEach((lvl, i) => {
    if (!lvl) return;
    const c = i % N;
    const row = Math.floor(i / N);
    const reach = REACH * (0.6 + fr() * 0.8);
    const weight = 0.55 + fr() * 0.9;
    const wobble = (fr() - 0.5) * 1.1;
    const delay = (Math.hypot(c - mid, row - mid) / maxDist) * 1.4 + fr() * 0.08;
    let near = samples[0];
    let best = Infinity;
    for (const sp of samples) {
      const d = Math.hypot(c - sp.x, row - sp.y);
      if (d < best) {
        best = d;
        near = sp;
      }
    }
    let cls = DA.cls(delay);
    let extra = "";
    if (best < reach) {
      const k = (1 - best / reach) ** 2;
      // Nudge along the cursor's own direction (a ripple), so squares never split apart and open a gap.
      const ahead = pathAt(Math.min(1, near.u + 0.01));
      const a = Math.atan2(ahead.y - near.y, ahead.x - near.x) + wobble * 0.5;
      const dist = Math.min(MAX_PUSH, (MAX_PUSH * k) / weight) * fp;
      const at = PUSH_START + near.u * PUSH_DUR - 0.25 + fr() * 0.2;
      extra = ` style="--dx:${Math.round(Math.cos(a) * dist * 10) / 10}px;--dy:${Math.round(Math.sin(a) * dist * 10) / 10}px;--b:${at.toFixed(2)}s"`;
      cls += " p";
    }
    byLevel[lvl].push(`<use href="#q" x="${fx + c * fp}" y="${fy + row * fp}" class="${cls}"${extra}/>`);
  });
  const faceSvg =
    `<g class="fs">` +
    // Light mode runs the ramp the other way, so dark hair stays dark and the face is not a negative.
    byLevel.map((u, lvl) => (u.length ? `<g class="g${theme === "dark" ? lvl : 16 - lvl} fc">${u.join("")}</g>` : "")).join("") +
    `</g>`;

  // Name in a 5x7 pixel font on a contribution-style grid.
  const word = cfg.headerWord.toUpperCase();
  const cols = word.length * 6 + 1;
  const rows = 9;
  const gp = 16;
  const gs = 14;
  const gx = 460;
  const gy = 46;
  const on = new Set();
  [...word].forEach((ch, li) => {
    const glyph = FONT5x7[ch];
    if (!glyph) throw new Error(`No 5x7 glyph for "${ch}"`);
    glyph.forEach((line, y) => [...line].forEach((px, x) => px === "#" && on.add(`${1 + li * 6 + x},${1 + y}`)));
  });
  const base = Array.from({ length: 7 }, () => []);
  const top = Array.from({ length: 7 }, () => []);
  const baseSh = [];
  const topSh = [];
  for (let c = 0; c < cols; c++) {
    for (let row = 0; row < rows; row++) {
      const delay = c * 0.03 + r() * 0.1;
      const cls = D.cls(delay);
      const x = gx + c * gp;
      const y = gy + row * gp;
      const roll = r();
      const lv = roll < 0.36 ? 0 : roll < 0.62 ? 1 : roll < 0.8 ? 2 : roll < 0.92 ? 3 : 4;
      const u = (dx) => `<use href="#Q" x="${x + dx}" y="${y + dx}" class="${cls}"/>`;
      if (lv) {
        base[lv].push(u(0));
        baseSh.push(u(1));
      }
      if (on.has(`${c},${row}`)) {
        top[6].push(u(0));
        topSh.push(u(1));
      } else if (r() < 0.08) {
        top[1].push(u(0));
        topSh.push(u(1));
      }
    }
  }
  const group = (arr, k) => arr.map((u, l) => (u.length ? `<g class="l${l} ${k}">${u.join("")}</g>` : "")).join("");

  const tx = gx;
  body += `<defs><rect id="q" width="${cell}" height="${cell}"/><rect id="Q" width="${gs}" height="${gs}"/>`;
  body += `<pattern id="pf" x="${fx}" y="${fy}" width="${fp}" height="${fp}" patternUnits="userSpaceOnUse"><rect width="${cell}" height="${cell}" class="l0"/></pattern>`;
  body += `<pattern id="pg" x="${gx}" y="${gy}" width="${gp}" height="${gp}" patternUnits="userSpaceOnUse"><rect width="${gs}" height="${gs}" class="l0"/></pattern></defs>`;
  body += `<rect x="${fx}" y="${fy}" width="${area}" height="${area}" fill="url(#pf)"/>`;
  body += faceSvg;
  body += `<rect x="${gx}" y="${gy}" width="${cols * gp - 2}" height="${rows * gp - 2}" fill="url(#pg)"/>`;
  body += `<g class="sd hb">${baseSh.join("")}</g>` + group(base, "hb");
  body += `<g class="sd ht">${topSh.join("")}</g>` + group(top, "ht");
  body += `<text x="${tx}" y="252" font-size="34" class="b rise ${D.cls(1.5)}">${esc(cfg.role)}</text>`;
  body += `<text x="${tx}" y="296" font-size="22" class="m rise ${D.cls(1.7)}">${esc(cfg.subtitle)}</text>`;
  body += `<g class="rise ${D.cls(1.9)}">${icon("line:pin", tx - 2, 315, 24, { strokeClass: "sm" })}<text x="${tx + 30}" y="334" font-size="22" class="m">${esc(cfg.location)}</text></g>`;
  // "Less ... More" legend, like the contribution graph.
  const lx = gx + cols * gp - 2 - (36 + 8 + 7 * 18 - 4 + 8 + 36);
  let legend = `<text x="${lx}" y="388" font-size="15" class="m">Less</text>`;
  for (let i = 0; i < 7; i++) {
    legend += i ? sq(lx + 44 + i * 18, 376, 14, `l${i}`) : emptySq(lx + 44, 376, 14);
  }
  legend += `<text x="${lx + 44 + 7 * 18 + 4}" y="388" font-size="15" class="m">More</text>`;
  body += `<g class="fade ${D.cls(2.2)}">${legend}</g>`;

  const pct = (s) => +((s / P) * 100).toFixed(2);
  const sweep = 2.6;
  const css =
    `.fc>use,.hb>use,.ht>use{animation-duration:${P}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:cubic-bezier(.2,.7,.2,1);transform-box:fill-box;transform-origin:center}` +
    `.fc>use{animation-name:pop;animation-delay:var(--a,0s)}.hb>use{animation-name:hb;opacity:0}.ht>use{animation-name:ht}` +
    // Pushed squares run a second animation on the separate "translate" property, so it adds to
    // the pop: a slow drift out, then home with a gentle overshoot, about 2 s in all.
    `.fc>use.p{animation-name:pop,push;animation-delay:var(--a,0s),var(--b,0s);animation-timing-function:cubic-bezier(.2,.7,.2,1),ease-in-out}` +
    `@keyframes push{0%{translate:0 0}${pct(0.75)}%{translate:var(--dx) var(--dy)}${pct(1.45)}%{translate:calc(var(--dx)*-0.12) calc(var(--dy)*-0.12)}${pct(1.85)}%{translate:calc(var(--dx)*0.04) calc(var(--dy)*0.04)}${pct(2.2)}%,100%{translate:0 0}}` +
    `@keyframes hb{0%{opacity:0;transform:scale(.2)}${pct(0.45)}%,${pct(sweep)}%{opacity:1;transform:scale(1)}${pct(sweep + 0.7)}%,100%{opacity:0;transform:scale(1)}}` +
    `@keyframes ht{0%,${pct(sweep)}%{opacity:0}${pct(sweep + 0.7)}%,${pct(clearAt)}%{opacity:1}${pct(clearAt + 0.5)}%,100%{opacity:0}}` +
    t.grey.map((col, i) => `.g${i + 1}{fill:${col}}`).join("") +
    DA.css() +
    D.css();

  return card({
    w: FULL, h: H, theme, period: P, clearAt, body, css,
    title: `${cfg.name}: ${cfg.role}`,
    desc: `Portrait of ${cfg.name} drawn in grey squares, the name ${word} spelled on a contribution graph, ${cfg.role}, ${cfg.subtitle}, ${cfg.location}.`,
  });
}

// ---------- about: git log --graph ----------

async function aboutCard(theme) {
  const D = new Delays(0.02);
  const rowsList = [];
  for (const c of cfg.about.commits) {
    rowsList.push({ ...c, lane: 0, merge: !!c.branch });
    for (const b of c.branch ?? []) rowsList.push({ message: b, lane: 1 });
  }
  const y0 = 92;
  const rh = 40;
  const lane = (l) => 52 + l * 30;
  const H = y0 + rowsList.length * rh + 12;
  const rowY = (i) => y0 + i * rh;
  const rowDelay = (i) => 0.2 + i * (1.8 / rowsList.length);
  let body = heading("about", cfg.about.command);

  // Main line, then the side branch that leaves at the merge and returns below it.
  const last = rowsList.length - 1;
  body += `<path class="draw sm" pathLength="1" fill="none" stroke-width="2.5" d="M${lane(0)} ${rowY(0)}V${rowY(last)}"/>`;
  const mi = rowsList.findIndex((r) => r.merge);
  if (mi >= 0) {
    let li = mi;
    while (rowsList[li + 1]?.lane === 1) li++;
    const ret = li + 1;
    const d = `M${lane(0)} ${rowY(mi)}C${lane(0)} ${rowY(mi) + 22} ${lane(1)} ${rowY(mi + 1) - 22} ${lane(1)} ${rowY(mi + 1)}` +
      `V${rowY(li)}C${lane(1)} ${rowY(li) + 22} ${lane(0)} ${rowY(ret) - 22} ${lane(0)} ${rowY(ret)}`;
    body += `<path class="draw sm ${D.cls(rowDelay(mi))}" pathLength="1" fill="none" stroke-width="2.5" d="${d}"/>`;
  }

  rowsList.forEach((row, i) => {
    const y = rowY(i);
    const x = lane(row.lane);
    const cls = D.cls(rowDelay(i));
    const lvl = i === 0 ? 6 : row.lane ? 4 : 5;
    body += `<g class="pop ${cls}">${sq(x - 7, y - 7, 14, `l${lvl}`)}</g>`;
    const hash = shortHash(row.message);
    const tx = 128;
    let line = `<tspan class="m">${hash}</tspan> `;
    if (row.ref) line += `<tspan class="b">(${esc(row.ref)})</tspan> `;
    line += esc(row.message);
    body += `<text x="${tx}" y="${y + 7}" font-size="20" xml:space="preserve" class="rise ${D.cls(rowDelay(i) + 0.1)}">${line}</text>`;
    if (row.date) body += `<text x="${FULL - 36}" y="${y + 7}" font-size="18" text-anchor="end" class="m fade ${D.cls(rowDelay(i) + 0.2)}">${esc(row.date)}</text>`;
  });

  const plain = cfg.about.commits.map((c) => c.message + (c.date ? ` (${c.date})` : "")).join(". ");
  return card({
    w: FULL, h: H, theme, body, css: D.css(),
    title: "About: git log --graph",
    desc: `Career shown as a git log, newest first. ${plain}.`,
  });
}

// ---------- stack ----------

async function stackCard(theme) {
  const D = new Delays(0.02);
  const perRow = 8;
  const tw = 136;
  const th = 116;
  const gap = 16;
  const x0 = (FULL - (perRow * tw + (perRow - 1) * gap)) / 2;
  const y0 = 72;
  const rowsN = Math.ceil(cfg.stack.length / perRow);
  const H = y0 + rowsN * (th + gap) + 14;
  let body = heading("stack", "ls");
  cfg.stack.forEach((s, i) => {
    const c = i % perRow;
    const row = Math.floor(i / perRow);
    const x = x0 + c * (tw + gap);
    const y = y0 + row * (th + gap);
    const fs = textWidth(s.name, 16) > tw - 12 ? 14 : 16;
    body +=
      `<g class="flip ${D.cls(0.1 + i * 0.08)}">` +
      `<rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="10" class="l0"/>` +
      icon(s.icon, x + tw / 2 - 20, y + 20, 40) +
      `<text x="${x + tw / 2}" y="${y + 92}" font-size="${fs}" text-anchor="middle">${esc(s.name)}</text></g>`;
  });
  return card({
    w: FULL, h: H, theme, body, css: D.css(),
    title: "Tech stack",
    desc: `Tools I use: ${cfg.stack.map((s) => s.name).join(", ")}.`,
  });
}

// ---------- stats (half) ----------

async function statsCard(theme) {
  const D = new Delays(0.02);
  const T = data.totals;
  const items = [
    ["commits", T.commits],
    ["PRs", T.pullRequests],
    ["issues", T.issues],
    ["stars", T.stars],
    ["repos", T.repos],
  ];
  const H = 360;
  const max = Math.max(...items.map((i) => i[1]), 1);
  const colW = (HALF - 48) / items.length;
  const base = 300;
  const bp = 18;
  let body = heading("stats", "git stats");
  body += `<text x="32" y="76" font-size="15" class="m">all time (log scale)</text>`;
  items.forEach(([label, n], k) => {
    const cx = Math.round(24 + colW * k + colW / 2);
    const blocks = n > 0 ? Math.max(1, Math.round((9 * Math.log10(n + 1)) / Math.log10(max + 1))) : 0;
    for (let b = 0; b < blocks; b++) {
      const lvl = Math.min(6, 2 + Math.round((b / 8) * 4));
      const cls = D.cls(0.15 + k * 0.12 + b * 0.07);
      for (let s = 0; s < 2; s++) {
        body += sq(cx - 17 + s * 18, base - (b + 1) * bp, 16, `l${lvl}`, `pop ${cls}`);
      }
    }
    const topY = base - blocks * bp - 12;
    body += `<text x="${cx}" y="${topY}" font-size="22" text-anchor="middle" class="b rise ${D.cls(0.3 + k * 0.12 + blocks * 0.07)}">${fmt(n)}</text>`;
    body += `<text x="${cx}" y="${base + 28}" font-size="16" text-anchor="middle" class="m">${label}</text>`;
  });
  return card({
    w: HALF, h: H, theme, body, css: D.css(), sample,
    title: "GitHub stats",
    desc: `${sample ? "Sample data. " : ""}${items.map(([l, n]) => `${fmt(n)} ${l}`).join(", ")}.`,
  });
}

// ---------- languages (half) ----------

const LANG_STYLES = [
  { kind: "solid", l: 6 },
  { kind: "solid", l: 4 },
  { kind: "solid", l: 2 },
  { kind: "ring", l: 6 },
  { kind: "ring", l: 4 },
  { kind: "dot", l: 6 },
  { kind: "solid", l: 1 },
];

function swatch(style, x, y, s, extra = "") {
  // Solid squares, outlined squares and squares with a dot, all sharp with a 1 px shadow.
  const shadow = `<rect x="${x + 1}" y="${y + 1}" width="${s}" height="${s}" class="sd"/>`;
  if (style.kind === "solid") return `<g class="${extra}">${shadow}<rect x="${x}" y="${y}" width="${s}" height="${s}" class="l${style.l}"/></g>`;
  if (style.kind === "ring") {
    const w = Math.max(2, Math.round(s / 5));
    return `<g class="${extra}">${shadow}<rect x="${x}" y="${y}" width="${s}" height="${s}" class="l0"/>` +
      `<rect x="${x + w / 2}" y="${y + w / 2}" width="${s - w}" height="${s - w}" fill="none" stroke-width="${w}" class="r${style.l}"/></g>`;
  }
  const inset = Math.round(s * 0.3);
  return `<g class="${extra}">${shadow}<rect x="${x}" y="${y}" width="${s}" height="${s}" class="l1"/><rect x="${x + inset}" y="${y + inset}" width="${s - 2 * inset}" height="${s - 2 * inset}" class="l${style.l}"/></g>`;
}

async function languagesCard(theme) {
  const t = THEMES[theme];
  const D = new Delays(0.02);
  const H = 360;
  const total = data.languages.reduce((s, l) => s + l.size, 0) || 1;
  const top = data.languages.slice(0, 6);
  const rest = data.languages.slice(6).reduce((s, l) => s + l.size, 0);
  const entries = top.map((l) => ({ name: l.name, size: l.size }));
  if (rest > 0) entries.push({ name: "Other", size: rest });
  // Largest remainder, so the squares add up to exactly 100.
  const raw = entries.map((e) => (e.size / total) * 100);
  const squares = raw.map(Math.floor);
  let left = 100 - squares.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => {
    if (left > 0) { squares[i]++; left--; }
  });
  entries.forEach((e, i) => {
    e.squares = squares[i];
    e.style = e.name === "Other" ? LANG_STYLES[6] : LANG_STYLES[i];
  });

  let body = heading("languages", "");
  body += `<text x="32" y="76" font-size="15" class="m">public repos, by code size</text>`;
  const gx = 32;
  const gy = 98;
  const gp = 23;
  let k = 0;
  for (const e of entries) {
    for (let n = 0; n < e.squares; n++, k++) {
      const x = gx + (k % 10) * gp;
      const y = gy + Math.floor(k / 10) * gp;
      body += swatch(e.style, x, y, 20, `pop ${D.cls(0.1 + k * 0.02)}`);
    }
  }
  const lx = 300;
  entries.forEach((e, i) => {
    const y = gy + 6 + i * 34;
    const cls = D.cls(0.4 + i * 0.15);
    body += `<g class="rise ${cls}">${swatch(e.style, lx, y - 2, 18)}<text x="${lx + 30}" y="${y + 13}" font-size="18">${esc(e.name)}</text>` +
      `<text x="${HALF - 32}" y="${y + 13}" font-size="18" text-anchor="end" class="m">${e.squares}%</text></g>`;
  });
  const css = t.ramp.map((c, i) => `.r${i}{stroke:${c}}`).join("") + D.css();
  return card({
    w: HALF, h: H, theme, body, css, sample,
    title: "Languages",
    desc: `${sample ? "Sample data. " : ""}Languages in public repositories by code size: ${entries.map((e) => `${e.name} ${e.squares}%`).join(", ")}.`,
  });
}

// ---------- streak ----------

async function streakCard(theme) {
  const D = new Delays(0.01);
  const cal = data.calendar;
  const { longest, current } = streaks(cal);
  const nz = cal.map((d) => d.count).filter((n) => n > 0).sort((a, b) => a - b);
  const q = (f) => nz[Math.min(nz.length - 1, Math.floor(nz.length * f))] ?? 1;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const levelOf = (n) => (n <= 0 ? 0 : 1 + cuts.filter((c) => n > c).length);

  const firstDow = new Date(cal[0].date + "T00:00:00Z").getUTCDay();
  const weeks = Math.ceil((cal.length + firstDow) / 7);
  const pitch = 22;
  const gx = Math.round((FULL - weeks * pitch) / 2);
  const gy = 110;
  const H = 400;
  let body = heading("streak", "");
  const total = data.totals.contributionsLastYear ?? cal.reduce((s, d) => s + d.count, 0);
  body += `<text x="${FULL - 36}" y="${sample ? 74 : 46}" font-size="18" text-anchor="end" class="m">${fmt(total)} contributions in the last year</text>`;

  let lastMonth = -1;
  const lit = [];
  cal.forEach((d, i) => {
    const pos = i + firstDow;
    const col = Math.floor(pos / 7);
    const row = pos % 7;
    const x = gx + col * pitch;
    const y = gy + row * pitch;
    const month = Number(d.date.slice(5, 7)) - 1;
    if (row === 0 && month !== lastMonth && Number(d.date.slice(8)) <= 7) {
      if (col < weeks - 2) body += `<text x="${x}" y="${gy - 12}" font-size="14" class="m">${MONTHS[month]}</text>`;
      lastMonth = month;
    }
    const lv = levelOf(d.count);
    const pcls = `pop ${D.cls(0.05 + col * 0.02)}`;
    body += lv ? sq(x, y, 18, `l${lv}`, pcls) : `<rect x="${x}" y="${y}" width="18" height="18" class="l0 ${pcls}"/>`;
    if (i >= longest.start && i <= longest.end && longest.len > 0) lit.push({ x, y });
  });
  const step = lit.length ? Math.min(0.1, 2.4 / lit.length) : 0;
  lit.forEach((p, j) => {
    body += sq(p.x, p.y, 18, "l6", `pop ${D.cls(1.3 + j * step)}`);
  });

  const lastActive = cal.findLastIndex((d) => d.count > 0);
  const range = (s) =>
    s.len > 0
      ? `${day(cal[s.start].date)} to ${day(cal[s.end].date)}`
      : lastActive >= 0 ? `last contribution ${day(cal[lastActive].date)}` : "no contributions yet";
  const days = (n) => `${fmt(n)} ${n === 1 ? "day" : "days"}`;
  const stats = [
    ["Total contributions", fmt(total), `${day(cal[0].date)} to ${day(cal.at(-1).date)}`],
    ["Current streak", days(current.len), range(current)],
    ["Longest streak", days(longest.len), range(longest)],
  ];
  const colW = (FULL - 2 * gx) / 3;
  stats.forEach(([label, value, sub], k) => {
    const x = gx + k * colW;
    const cls = D.cls(1.0 + k * 0.2);
    body += `<g class="rise ${cls}"><text x="${x}" y="306" font-size="16" class="m">${label}</text>` +
      `<text x="${x}" y="342" font-size="30" class="b">${value}</text>` +
      `<text x="${x}" y="370" font-size="15" class="m">${sub}</text></g>`;
  });
  return card({
    w: FULL, h: H, theme, body, css: D.css(), sample,
    title: "Contribution streak",
    desc: `${sample ? "Sample data. " : ""}${fmt(total)} contributions in the last year. Current streak ${days(current.len)} (${range(current)}). Longest streak ${days(longest.len)} (${range(longest)}).`,
  });
}

// ---------- projects ----------

async function projectsHeading(theme) {
  const D = new Delays(0.02);
  let body = heading("projects", "ls -t", 56);
  for (let i = 0; i < 7; i++) {
    const x = FULL - 36 - (7 - i) * 22 + 4;
    body += i ? sq(x, 38, 18, `l${i}`, `pop ${D.cls(0.1 + i * 0.08)}`) : `<rect x="${x}" y="38" width="18" height="18" class="l0 pop ${D.cls(0.1)}"/>`;
  }
  return card({ w: FULL, h: 92, theme, body, css: D.css(), title: "Projects", desc: "Selected projects." });
}

async function projectCard(theme, p) {
  const D = new Delays(0.02);
  const H = 260;
  // His own label wins, then the repository's primary language, then the first tag.
  const lang = p.language || data.projects?.[p.repo]?.language || p.tags[0];
  const tags = p.tags.filter((tag) => tag !== lang);
  let body = "";
  body += `<text x="32" y="56" font-size="26" class="b rise ${D.cls(0.1)}">${esc(p.name)}</text>`;
  for (let i = 0; i < 5; i++) {
    body += sq(HALF - 32 - (5 - i) * 18 + 4, 38, 14, `l${i + 2}`, `pop ${D.cls(0.15 + i * 0.08)}`);
  }
  wrap(p.description, 54).slice(0, 5).forEach((line, i) => {
    body += `<text x="32" y="${96 + i * 25}" font-size="17" class="m fade ${D.cls(0.35 + i * 0.1)}">${esc(line)}</text>`;
  });
  let x = 32;
  const by = 220;
  body += sq(x, by - 12, 14, "l5", `pop ${D.cls(0.9)}`);
  body += `<text x="${x + 22}" y="${by}" font-size="16" class="fade ${D.cls(0.95)}">${esc(lang)}</text>`;
  x += 22 + textWidth(lang, 16) + 20;
  tags.forEach((tag, i) => {
    const w = textWidth(tag, 14) + 20;
    if (x + w > HALF - 32) return;
    body += `<g class="pop ${D.cls(1.0 + i * 0.1)}"><rect x="${x}" y="${by - 19}" width="${w}" height="28" rx="7" class="l0"/>` +
      `<text x="${x + w / 2}" y="${by}" font-size="14" text-anchor="middle">${esc(tag)}</text></g>`;
    x += w + 8;
  });
  return card({
    w: HALF, h: H, theme, body, css: D.css(),
    title: p.name,
    desc: `${p.description} Language: ${lang}. Tags: ${p.tags.join(", ")}.`,
  });
}

// ---------- links ----------

async function linkCard(theme, l) {
  const D = new Delays(0.02);
  const W = 300;
  const H = 84;
  let body = `<g class="pop ${D.cls(0.1)}">${icon(l.icon, 28, 26, 32)}</g>`;
  body += `<text x="78" y="51" font-size="24" class="b rise ${D.cls(0.25)}">${esc(l.name)}</text>`;
  for (let i = 0; i < 3; i++) {
    body += sq(W - 28 - (3 - i) * 16 + 2, 36, 12, `l${3 + i}`, `pop ${D.cls(0.35 + i * 0.1)}`);
  }
  return card({ w: W, h: H, theme, body, css: D.css(), title: l.name, desc: `${l.name}: ${l.url.replace(/^mailto:/, "")}` });
}

// ---------- footer ----------

async function footerCard(theme) {
  const D = new Delays(0.02);
  const H = 196;
  const n = 40;
  const p = 28;
  const x0 = 36;
  let body = `<text x="${x0}" y="56" font-size="20"><tspan class="m">~ $ </tspan>${esc(cfg.footer.command)}</text>`;
  for (let i = 0; i < n; i++) {
    body += emptySq(x0 + i * p, 84, 24);
    body += sq(x0 + i * p, 84, 24, `l${i === n - 1 ? 6 : 5}`, `pop ${D.cls(0.3 + i * 0.045)}`);
  }
  body += `<text x="${x0 + n * p + 10}" y="103" font-size="20" class="b fade ${D.cls(0.3 + n * 0.045)}">100%</text>`;
  body += `<text x="${x0}" y="156" font-size="20" class="m rise ${D.cls(0.5 + n * 0.045)}">${esc(cfg.footer.done)}</text>`;
  return card({ w: FULL, h: H, theme, body, css: D.css(), title: cfg.footer.command, desc: `${cfg.footer.command}: ${cfg.footer.done}` });
}

// ---------- write everything ----------

const outDir = path.join(here, "cards");
await mkdir(outDir, { recursive: true });

const jobs = [
  ["header", headerCard],
  ["about", aboutCard],
  ["stack", stackCard],
  ["stats", statsCard],
  ["languages", languagesCard],
  ["streak", streakCard],
  ["projects", projectsHeading],
  ...cfg.projects.map((p, i) => [`project-${i + 1}`, (th) => projectCard(th, p)]),
  ...cfg.links.map((l) => [`link-${l.name.toLowerCase()}`, (th) => linkCard(th, l)]),
  ["footer", footerCard],
];

const alts = {};
for (const [name, fn] of jobs) {
  for (const theme of ["dark", "light"]) {
    const svg = await fn(theme);
    await writeFile(path.join(outDir, `${name}-${theme}.svg`), svg);
    if (theme === "dark") {
      const title = svg.match(/<title id="t">([^<]*)/)[1];
      const desc = svg.match(/<desc id="d">([^<]*)/)[1];
      alts[name] = `${title}. ${desc}`;
    }
  }
}

function pic(name, width) {
  const src = (th) => `profile/cards/${name}-${th}.svg`;
  return (
    `<picture><source media="(prefers-color-scheme: dark)" srcset="${src("dark")}">` +
    `<source media="(prefers-color-scheme: light)" srcset="${src("light")}">` +
    `<img src="${src("light")}" width="${width}" alt="${alts[name]}"></picture>`
  );
}
const pairs = (arr) => arr.reduce((acc, x, i) => (i % 2 ? acc[acc.length - 1].push(x) : acc.push([x]), acc), []);
const linked = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;

const readme = [
  `<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->`,
  `<p align="center">${pic("header", "100%")}</p>`,
  `<p align="center">${pic("about", "100%")}</p>`,
  `<p align="center">${pic("stack", "100%")}</p>`,
  `<p align="center">${pic("stats", "49%")} ${pic("languages", "49%")}</p>`,
  `<p align="center">${pic("streak", "100%")}</p>`,
  `<p align="center">${pic("projects", "100%")}</p>`,
  ...pairs(cfg.projects).map((pair, k) =>
    `<p align="center">\n${pair.map((p, j) => linked(p.url, pic(`project-${k * 2 + j + 1}`, "49%"))).join("\n")}\n</p>`),
  `<p align="center">\n${cfg.links.map((l) => linked(l.url, pic(`link-${l.name.toLowerCase()}`, "23%"))).join("\n")}\n</p>`,
  `<p align="center">${pic("footer", "100%")}</p>`,
].join("\n\n") + "\n";

await writeFile(path.join(root, "README.md"), readme);
console.log(`Rendered ${jobs.length * 2} cards into profile/cards/ and wrote README.md${sample ? " (sample data)" : ""}.`);
