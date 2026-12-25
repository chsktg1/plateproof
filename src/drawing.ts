import type { Geometry } from './geometry';

// Numbers in the part layer stay in exact millimeters. Approximation is for
// presentation (labels, arrows and viewBox padding) only.
export function brief(value: string) {
  const n = Number(value);
  if (value.length <= 8) return value;
  return '≈' + Number(n.toPrecision(5)).toString();
}

export function drawing(g: Geometry, invalid = false, dimensions = true): string {
  const { width, height, diameter, offset, radius, centers } = g;
  const [w, h, o, r] = [width, height, offset, radius].map(Number);
  const u = Math.max(w / 100, h / 65, (o + r) / 110, r / 50);
  const pad = 15 * u;
  const x0 = Math.min(0, o - r, w - o - r),
    y0 = Math.min(0, o - r, h - o - r);
  const vw = w - 2 * x0 + 2 * pad,
    vh = h - 2 * y0 + 2 * pad;
  const ink = invalid ? '#cb303c' : '#205bd5';
  const fill = invalid ? '#ffeded' : '#e0ecff';
  const measure = invalid ? '#b52734' : '#354666';
  const f = (n: number) => Number(n.toPrecision(12));
  const line = (x: number, y: number, X: number, Y: number, style = '') =>
    `<path d="M${f(x)} ${f(y)} L${f(X)} ${f(Y)}" ${style}/>`;
  const arrow = (x: number, y: number, a: number) =>
    `<path transform="translate(${f(x)} ${f(y)}) rotate(${a}) scale(${u})" d="M0 0 L1.65 -.52 L1.65 .52 Z" fill="${measure}" stroke="none"/>`;
  function label(x: number, y: number, text: string, vertical = false) {
    return `<text transform="translate(${f(x)} ${f(y)}) rotate(${vertical ? -90 : 0})" text-anchor="middle" dy=".34em" fill="${measure}" stroke="none" font-family="ui-monospace,Consolas,monospace" font-weight="600" font-size="${2.9 * u}">${text}</text>`;
  }
  function dim(vertical: boolean, from: number, to: number, base: number, axis: number, value: string) {
    const pos = (a: number, b: number): [number, number] => (vertical ? [b, a] : [a, b]);
    const sign = Math.sign(axis - base),
      angle = vertical ? 90 : 0;
    const text = brief(value),
      small = to - from < (text.length * 1.9 + 5) * u;
    const gap = (text.length * 0.97 + 1) * u;
    const mid = (from + to) / 2;
    let svg = '';
    for (const p of [from, to])
      svg += line(
        ...pos(p, base + sign * u),
        ...pos(p, axis + sign * 1.6 * u),
        `opacity=".68" stroke-width="${u * 0.15}"`,
      );
    if (small) {
      svg +=
        line(...pos(from - 3 * u, axis), ...pos(to + 4 * u, axis)) +
        label(...pos(to + 4 * u + gap, axis), text, vertical);
    } else {
      svg +=
        line(...pos(from, axis), ...pos(mid - gap, axis)) +
        line(...pos(mid + gap, axis), ...pos(to, axis)) +
        label(...pos(mid, axis), text, vertical);
    }
    return (
      svg +
      arrow(...pos(from, axis), angle + (small ? 180 : 0)) +
      arrow(...pos(to, axis), angle + (small ? 0 : 180))
    );
  }
  function annotations() {
    const farX = w - x0,
      farY = h - y0;
    let svg = dim(false, 0, w, 0, y0 - 8 * u, width) + dim(true, 0, h, 0, x0 - 8 * u, height);
    svg += dim(false, 0, o, h, farY + 8 * u, offset) + dim(true, 0, o, w, farX + 8 * u, offset);
    const diag = r / Math.SQRT2;
    const tx = w - o - diag,
      ty = o + diag;
    const text = '4× Ø' + brief(diameter);
    if (
      w > u * (34 + text.length * 2) &&
      h > 38 * u &&
      tx > u * (15 + text.length * 2) &&
      ty + 13 * u < h &&
      o + r < w / 3
    ) {
      const ex = tx - 10 * u,
        ey = ty + 10 * u;
      svg +=
        line(tx, ty, ex, ey) +
        line(ex, ey, ex - 5 * u, ey) +
        arrow(tx, ty, 135) +
        label(ex - (6.3 + text.length * 0.88) * u, ey, text);
    } else svg += label(w / 2, y0 - 2.8 * u, text);
    return svg;
  }
  const holes = centers
    .map(([x, y], i) => `<circle id="hole-${i + 1}" cx="${x}" cy="${y}" r="${radius}"/>`)
    .join('');
  const cross = centers
    .map(([x, y]) => {
      const reach = Math.min(r * 0.62, 2.4 * u);
      return line(+x - reach, +y, +x + reach, +y) + line(+x, +y - reach, +x, +y + reach);
    })
    .join('');
  // A clipped second pass paints only the part of each disk outside the plate.
  const over =
    Number(g.edgeGap) < 0
      ? `<defs><clipPath id="outside"><path clip-rule="evenodd" d="M${x0 - pad} ${y0 - pad}h${vw}v${vh}h-${vw}Z M0 0H${width}V${height}H0Z"/></clipPath></defs>
    <g clip-path="url(#outside)" fill="#e11d36" data-overhang-mm="${g.edgeGap.slice(1)}"><use href="#holes" /></g>`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(vw)}mm" height="${f(vh)}mm" viewBox="${f(x0 - pad)} ${f(y0 - pad)} ${f(vw)} ${f(vh)}" role="img" aria-labelledby="drawing-title" data-units="mm">
    <title id="drawing-title">${invalid ? 'Invalid' : 'Checked'} mounting plate, ${width} × ${height} mm, four Ø${diameter} mm holes, center offset ${offset} mm</title>
    <rect id="plate" x="0" y="0" width="${width}" height="${height}" fill="${fill}" stroke="${ink}" stroke-width="${0.43 * u}"/>
    <g fill="${invalid ? '#ffd2d6' : '#ffffff'}" stroke="${ink}" stroke-width="${0.4 * u}"><g id="holes">${holes}</g></g>
    ${over}
    <g stroke="${ink}" stroke-width="${0.21 * u}">${cross}</g>
    ${dimensions ? `<g id="dimensions" stroke="${measure}" stroke-width="${u * 0.19}" fill="none">${annotations()}</g>` : ''}
  </svg>`;
}
