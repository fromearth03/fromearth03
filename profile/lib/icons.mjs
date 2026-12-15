// Logos from simple-icons, drawn in one colour. Simple line icons where simple-icons has no logo.
import * as si from "simple-icons";

const LINE = {
  cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.6-1.2A4.6 4.6 0 0 0 7 18.5z"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5v6M8 7.5v.01M12 16.5v-6M12 13.5a3 3 0 0 1 6 0v3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',
};

// Returns SVG markup for a 24x24 icon placed at (x, y) and scaled to `size` pixels.
// Logos use a fill class; line icons use a stroke class.
export function icon(key, x, y, size, { fillClass = "fi", strokeClass = "st" } = {}) {
  const s = +(size / 24).toFixed(4);
  const at = `transform="translate(${x} ${y}) scale(${s})"`;
  if (key.startsWith("line:")) {
    const body = LINE[key.slice(5)] ?? LINE.code;
    return `<g ${at} class="ln ${strokeClass}">${body}</g>`;
  }
  const logo = si[key];
  if (!logo) return `<g ${at} class="ln ${strokeClass}">${LINE.code}</g>`;
  return `<g ${at}><path class="${fillClass}" d="${logo.path}"/></g>`;
}
