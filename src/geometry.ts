import Decimal from 'decimal.js';
import { keys, labels, type Fields, type Key } from './extractor';

const D = Decimal.clone({ precision: 64 });
export interface Geometry {
  width: string;
  height: string;
  diameter: string;
  offset: string;
  radius: string;
  centers: [string, string][];
  edgeGap: string;
  holeGap: string;
}
export interface Check {
  geometry?: Geometry;
  errors: string[];
  bad: Key[];
}
export function check(fields: Fields): Check {
  const bad = keys.filter(
    (k) =>
      typeof fields[k] !== 'string' ||
      !/^(?:\d{1,9}(?:\.\d{0,25})?|\.\d{1,25})$/.test(fields[k]) ||
      new D(fields[k]).lt(k === 'offset' ? 0 : '0.001') ||
      new D(fields[k]).gt(1_000_000),
  );
  if (bad.length)
    return {
      bad,
      errors: bad.map(
        (k) => labels[k] + ': enter ' + (k === 'offset' ? '0' : '0.001') + ' to 1,000,000 mm.',
      ),
    };
  const [w, h, d, o] = keys.map((k) => new D(fields[k]));
  const r = d.div(2);
  const x = w.minus(o),
    y = h.minus(o);
  const edgeGap = D.min(o, x, y).minus(r);
  // The nearest pair in a Cartesian 2x2 pattern always shares a row or column.
  const holeGap = D.min(x.minus(o).abs(), y.minus(o).abs()).minus(d);
  const centers: [string, string][] = [
    [o.toFixed(), o.toFixed()],
    [x.toFixed(), o.toFixed()],
    [o.toFixed(), y.toFixed()],
    [x.toFixed(), y.toFixed()],
  ];
  const errors: string[] = [];
  if (o.gt(D.min(w, h).div(2)))
    errors.push('Offset crosses the plate midline. Reduce the center offset.');
  if (edgeGap.lt(0)) errors.push(edgeGap.abs().toFixed() + ' mm overhang beyond the plate edge.');
  if (edgeGap.eq(0)) errors.push('Holes touch the plate edge. Leave a positive gap.');
  if (holeGap.lt(0)) errors.push('Holes overlap by ' + holeGap.abs().toFixed() + ' mm.');
  if (holeGap.eq(0)) errors.push('Holes touch. Leave a positive gap between them.');
  return {
    errors,
    bad: errors.length ? ['diameter', 'offset'] : [],
    geometry: {
      width: w.toFixed(),
      height: h.toFixed(),
      diameter: d.toFixed(),
      offset: o.toFixed(),
      radius: r.toFixed(),
      centers,
      edgeGap: edgeGap.toFixed(),
      holeGap: holeGap.toFixed(),
    },
  };
}
