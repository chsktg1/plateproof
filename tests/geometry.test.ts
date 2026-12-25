import { test, expect } from 'vitest';
import { check } from '../src/geometry';
import { examples } from '../src/fixtures';
import { localExtractor } from '../src/extractor';
import { makeFile } from '../src/export';

const fields = { width: '100', height: '60', diameter: '8', offset: '10' };
const source = examples[0][1];
const result = localExtractor.extract(source);

test('the standard plate has exactly four symmetric centers, radius 4 and edge gap 6', () => {
  expect(check(fields)).toEqual({
    bad: [],
    errors: [],
    geometry: {
      ...fields,
      radius: '4',
      centers: [
        ['10', '10'],
        ['90', '10'],
        ['10', '50'],
        ['90', '50'],
      ],
      edgeGap: '6',
      holeGap: '32',
    },
  });
});
test('3 mm offset is a 1 mm overhang, not an absolute clearance', () => {
  const c = check({ ...fields, offset: '3' });
  expect(c.geometry?.edgeGap).toBe('-1');
  expect(c.errors).toEqual(['1 mm overhang beyond the plate edge.']);
  expect(c.bad).toContain('offset');
});
test.each([
  [{ offset: '3' }, /1 mm overhang/],
  [{ offset: '27' }, /overlap by 2 mm/],
  [{ width: '24' }, /overlap by 4 mm/],
  [{ height: '20' }, /overlap by 8 mm/],
  [{ offset: '4' }, /touch the plate/],
  [{ offset: '26' }, /Holes touch/],
  [{ offset: '45' }, /midline/],
  [{ width: '0' }, /Width/],
  [{ height: '-1' }, /Height/],
  [{ diameter: '' }, /Hole diameter/],
  [{ diameter: 'Infinity' }, /Hole diameter/],
  [{ offset: 'NaN' }, /Center offset/],
  [{ width: '1e4' }, /Width/],
  [{ offset: '1000001' }, /Center offset/],
] as const)('blocks both files for %j', (patch, reason) => {
  const f = { ...fields, ...patch };
  expect(check(f).errors.join(' ')).toMatch(reason);
  for (const type of ['svg', 'json'] as const)
    expect(() => makeFile(type, source, result, f)).toThrow(reason);
});
test('near-boundary decisions are not rounded to the displayed label', () => {
  const c = check({ ...fields, offset: '3.99999999999999999999999' });
  expect(c.geometry?.edgeGap).toBe('-0.00000000000000000000001');
  expect(c.errors).toHaveLength(1);
  expect(check({ ...fields, offset: '4.00000000000000000000001' }).errors).toEqual([]);
});
test('compare the closed form with all edges and all six Euclidean pair distances on 480 small patterns', () => {
  let cases = 0;
  for (const width of [12, 24, 30, 45, 60])
    for (const height of [16, 23, 40, 60])
      for (const diameter of [2, 5, 8])
        for (const offset of [0, 1, 3, 5, 7, 8, 10, 13]) {
          const c = check({
            width: String(width),
            height: String(height),
            diameter: String(diameter),
            offset: String(offset),
          });
          const points = c.geometry!.centers.map((p) => p.map(Number));
          const gap =
            Math.min(...points.flatMap(([x, y]) => [x, y, width - x, height - y])) - diameter / 2;
          const web =
            Math.min(
              ...points.flatMap(([x, y], i) =>
                points.slice(i + 1).map(([a, b]) => Math.hypot(a - x, b - y)),
              ),
            ) - diameter;
          expect(Number(c.geometry!.edgeGap)).toBe(gap);
          expect(Number(c.geometry!.holeGap)).toBe(web);
          expect(!c.errors.length).toBe(gap > 0 && web > 0 && 2 * offset <= Math.min(width, height));
          cases++;
        }
  expect(cases).toBe(480);
});
