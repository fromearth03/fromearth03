// Turns the photo into a grid of grey levels: 0 = empty square, 1 (darkest) to `levels` (brightest).
// Same preparation as the portfolio site's portrait.
import sharp from "sharp";

export async function faceGrid(file, { crop, size, levels = 15, median = 7, blur = 1.0 }) {
  // Clean the skin on the full-size crop before shrinking. This is a separate step because
  // sharp would otherwise run these after the resize. A median removes small spots, stubble
  // and grain but keeps sharp edges such as the eyes and hairline; a light blur smooths the rest.
  const cleaned = await sharp(file)
    .extract({ left: crop.left, top: crop.top, width: crop.width, height: crop.height })
    .median(median)
    .blur(blur)
    .png()
    .toBuffer();
  const { data } = await sharp(cleaned)
    .resize(size, size, { kernel: "cubic" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lum = [];
  const alpha = [];
  for (let i = 0; i < size * size; i++) {
    lum.push(0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]);
    alpha.push(data[i * 4 + 3]);
  }

  // Grey levels straight from brightness. The darkest 1% and brightest 0.2% are clipped,
  // so one stray pixel does not flatten the rest.
  const visible = lum.filter((_, i) => alpha[i] >= 110).sort((a, b) => a - b);
  const lo = visible[Math.floor(visible.length * 0.01)];
  const hi = visible[Math.floor(visible.length * 0.998)];
  // Soft highlights: the photo is lit from one side, so the bright cheek and forehead would
  // otherwise turn into flat white patches next to grey ones.
  const tone = (t) => {
    const x = Math.min(1, Math.max(0, t));
    const soft = x < 0.6 ? x : 0.6 + (x - 0.6) * 0.55;
    return soft / 0.82;
  };
  return lum.map((v, i) => (alpha[i] < 110 ? 0 : 1 + Math.round(tone((v - lo) / (hi - lo)) * (levels - 1))));
}
