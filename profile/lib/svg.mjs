// Shared helpers for the profile cards: themes, fonts, animation CSS and the card frame.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import subsetFont from "subset-font";

// Same greys as the portfolio site: 15 steps between two ends, empty squares stay faint.
const hex = (a, b, t) =>
  "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
const greys = (from, to) => Array.from({ length: 15 }, (_, i) => hex(from, to, i / 14));
// The six contribution-style levels use every few steps of the 15.
const SIX = [3, 5, 7, 10, 12, 15];

function theme(base, empty, grey, shadow) {
  return { ...base, grey, shadow, empty, ramp: [empty, ...SIX.map((l) => grey[l - 1])] };
}

export const THEMES = {
  dark: theme(
    { bg: "#0d1117", border: "#30363d", text: "#e6edf3", muted: "#8b949e" },
    "#161b22",
    greys([30, 30, 34], [232, 232, 232]),
    "rgba(0,0,0,0.5)",
  ),
  light: theme(
    { bg: "#ffffff", border: "#d0d7de", text: "#1f2328", muted: "#59636e" },
    "#ebedf0",
    greys([228, 231, 236], [17, 24, 39]),
    "rgba(15,23,42,0.12)",
  ),
};

// JetBrains Mono advance width is 600 units per 1000 em.
export const CHAR = 0.6;
export const textWidth = (s, size) => [...String(s)].length * CHAR * size;

export const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const unesc = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export const shortHash = (text) => createHash("sha1").update(text).digest("hex").slice(0, 7);

// Small seeded random generator, so every render of the same data is byte-identical.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrap(text, maxChars) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? line + " " + word : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export const fmt = (n) => n.toLocaleString("en-US");

let fontFiles;
export async function loadFonts(dir) {
  fontFiles = {
    400: await readFile(path.join(dir, "JetBrainsMono-Regular.ttf")),
    700: await readFile(path.join(dir, "JetBrainsMono-Bold.ttf")),
  };
}

async function fontFaces(body) {
  const chars = new Set();
  const re = /<text\b[^>]*>([\s\S]*?)<\/text>/g;
  let m;
  while ((m = re.exec(body))) for (const c of unesc(m[1].replace(/<[^>]*>/g, ""))) chars.add(c);
  if (!chars.size) return "";
  const text = [...chars].sort().join("");
  const faces = [];
  const weights = /class="[^"]*\bb\b/.test(body) ? [400, 700] : [400];
  for (const w of weights) {
    const woff2 = await subsetFont(fontFiles[w], text, { targetFormat: "woff2" });
    faces.push(
      `@font-face{font-family:JBM;font-weight:${w};src:url(data:font/woff2;base64,${woff2.toString("base64")}) format("woff2")}`,
    );
  }
  return faces.join("");
}

// Collects animation delays into a few shared classes instead of one inline style per square.
export class Delays {
  constructor(step = 0.02, { prop = "animation-delay", prefix = "d" } = {}) {
    this.step = step;
    this.prop = prop;
    this.prefix = prefix;
    this.map = new Map();
  }
  cls(seconds) {
    const key = Math.round(Math.max(0, seconds) / this.step);
    if (!this.map.has(key)) this.map.set(key, `${this.prefix}${this.map.size.toString(36)}`);
    return this.map.get(key);
  }
  css() {
    return [...this.map]
      .map(([k, c]) => `.${c}{${this.prop}:${+(k * this.step).toFixed(3)}s}`)
      .join("");
  }
}

// One loop: build in `inS` seconds, hold, clear in `outS` seconds starting at `clearAt`, stay empty.
export function loopKeyframes(name, period, { inS = 0.45, clearAt, outS = 0.4, from, to }) {
  const p = (s) => +((s / period) * 100).toFixed(2);
  const a = p(inS);
  const c = p(clearAt);
  const e = p(clearAt + outS);
  return `@keyframes ${name}{0%{${from}}${a}%,${c}%{${to}}${e}%,100%{${from}}}`;
}

export function animCss(period, clearAt) {
  return [
    loopKeyframes("pop", period, { clearAt, from: "opacity:0;transform:scale(.2)", to: "opacity:1;transform:scale(1)" }),
    loopKeyframes("fade", period, { inS: 0.6, clearAt, from: "opacity:0", to: "opacity:1" }),
    loopKeyframes("rise", period, { inS: 0.6, clearAt, from: "opacity:0;transform:translateY(6px)", to: "opacity:1;transform:translateY(0)" }),
    loopKeyframes("flip", period, { inS: 0.5, clearAt, from: "opacity:0;transform:scaleX(0)", to: "opacity:1;transform:scaleX(1)" }),
    loopKeyframes("draw", period, { inS: 1.8, clearAt, from: "stroke-dashoffset:1;opacity:1", to: "stroke-dashoffset:0;opacity:1" }) +
      "",
    `.pop,.fade,.rise,.flip,.draw{animation-duration:${period}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:cubic-bezier(.2,.7,.2,1);transform-box:fill-box;transform-origin:center}`,
    ".pop{animation-name:pop}.fade{animation-name:fade}.rise{animation-name:rise}.flip{animation-name:flip}",
    ".draw{animation-name:draw;stroke-dasharray:1 1;stroke-dashoffset:0}",
  ].join("");
}

export function rampCss(t) {
  return t.ramp.map((c, i) => `.l${i}{fill:${c}}`).join("");
}

export const sampleBadge = (w, t) => {
  const label = "Sample data";
  const bw = textWidth(label, 14) + 20;
  return `<g><rect x="${w - 24 - bw}" y="22" width="${bw}" height="26" rx="6" fill="none" stroke="${t.muted}" stroke-dasharray="4 3"/><text x="${w - 24 - bw / 2}" y="40" font-size="14" text-anchor="middle" class="m">${label}</text></g>`;
};

export async function card({ w, h, theme, title, desc, body, css = "", period = 12, clearAt, sample = false }) {
  const t = THEMES[theme];
  const content = body + (sample ? sampleBadge(w, t) : "");
  const fonts = await fontFaces(content);
  const style = [
    fonts,
    `text{font-family:JBM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-ligatures:none;font-feature-settings:"calt" 0,"liga" 0;fill:${t.text}}`,
    `.m{fill:${t.muted}}.b{font-weight:700}.fi{fill:${t.text}}.fm{fill:${t.muted}}`,
    // Every square casts a 1 px shadow down and to the right, like the portfolio portrait.
    `.sd{fill:${t.shadow}}.fs{filter:drop-shadow(1px 1px 0 ${t.shadow})}`,
    `.st{stroke:${t.text}}.sm{stroke:${t.muted}}.ln{fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}`,
    rampCss(t),
    animCss(period, clearAt ?? period - 3),
    css,
    "@media (prefers-reduced-motion:reduce){*{animation:none!important}}",
  ].join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="t d">` +
    `<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>` +
    `<style>${style}</style>` +
    `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>` +
    content +
    `</svg>\n`
  );
}

// Card heading such as "~/about $ git log --graph --oneline".
export function heading(dir, cmd, y = 46, x = 32) {
  return (
    `<text x="${x}" y="${y}" font-size="18"><tspan class="m">~/${esc(dir)}</tspan>` +
    (cmd ? `<tspan class="m"> $ </tspan><tspan>${esc(cmd)}</tspan>` : "") +
    `</text>`
  );
}

// A sharp square on whole pixels with its 1 px shadow; both share the same animation classes.
export function sq(x, y, size, cls, anim = "", extra = "") {
  const X = Math.round(x);
  const Y = Math.round(y);
  const a = anim ? ` ${anim}` : "";
  return (
    `<rect x="${X + 1}" y="${Y + 1}" width="${size}" height="${size}" class="sd${a}"/>` +
    `<rect x="${X}" y="${Y}" width="${size}" height="${size}" class="${cls}${a}"${extra}/>`
  );
}

// An empty square: same grid, no shadow.
export const emptySq = (x, y, size) =>
  `<rect x="${Math.round(x)}" y="${Math.round(y)}" width="${size}" height="${size}" class="l0"/>`;
