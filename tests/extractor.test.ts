import { expect, test } from 'vitest';
import { localExtractor, normalize } from '../src/extractor';
import { examples } from '../src/fixtures';

const { extract } = localExtractor;
const standard = { width: '100', height: '60', diameter: '8', offset: '10' };
function read(text: string) {
  const res = extract(text);
  if (!res.ok) throw Error(res.questions.join(' '));
  return res;
}

test.each([
  examples[0][1],
  '100 × 60 mm plate with 8 mm diameter holes centered 10 mm from adjacent edges',
  '100mm by 6 cm rectangular plate with 4 holes, Ø8 mm, centres 1 cm from the edges.',
  '10 x 6 cm mounting plate, four holes, 8 mm diameter, 10 mm center offset.',
  '100 x 60 mm plate, 4 holes, 8 mm in diameter with hole centers at 10 mm from the edges.',
  '100x60mm plate with four holes of radius 4 mm, centered 10 mm from the edges.',
  '100 × 60 mm plate with 4 holes, diameter 8 mm and edge clearance 6 mm.',
  '100 by 60 millimeters plate, 4 holes, clearance 6 mm and diameter 8 mm.',
  examples[3][1],
  '100 by 60 mm plate, four 8 mm diameter holes with 10 mm from each edge to the hole center.',
  '100 x 60 mm plate with four holes, diameter 8 mm, 6 mm from the plate edge to the hole rim.',
  '100 x 60 mm plate with four 8 mm diameter holes, hole rims 6 mm from the edges.',
  '100 × 60 mm plate with four 8 mm diameter holes. Centers are offset 10 mm from adjacent edges.',
  '500/127 × 300/127 in plate with 4 holes, diameter 40/127 in, center offset 50/127 in.',
])('normalizes %s', (s) => expect(read(s).fields).toEqual(standard));

test('evidence uses exact positions, including shared units, hole count and repeated numbers', () => {
  const s = 'Make a 100 × 60 mm plate with 4 holes, radius 4 mm, edge clearance 4 mm.';
  const { evidence: e, fields } = read(s);
  expect(fields).toEqual({ ...standard, offset: '8' });
  expect(e.count?.start).toBe(s.indexOf('4 holes'));
  expect(e.width.unit).toEqual(e.height.unit);
  expect(e.size.number.start).toBe(s.indexOf('4 mm'));
  expect(e.distance.number.start).toBe(s.lastIndexOf('4 mm'));
  expect(e.size.phrase.text).toBe('radius 4 mm');
  expect(e.distance.phrase.text).toBe('edge clearance 4 mm');
  for (const m of [e.width, e.height, e.size, e.distance]) {
    for (const span of [m.number, m.unit, m.phrase])
      expect(s.slice(span.start, span.end)).toBe(span.text);
  }
});
test('the final r of four is not a radius marker', () => {
  const e = read(examples[0][1]).evidence;
  expect(e.sizeKind).toBe('diameter');
  expect(e.size.phrase.text).toBe('8 mm diameter');
  expect(e.distance.phrase.text).toBe('centered 10 mm');
});
test('a fabricated quote, reused number, or unrelated unit fails the extraction boundary', () => {
  const { source, evidence: e } = read(examples[0][1]);
  expect(() =>
    normalize(source, { ...e, size: { ...e.size, phrase: { ...e.size.phrase, text: '8 inch' } } }),
  ).toThrow();
  expect(() => normalize(source, { ...e, distance: e.size })).toThrow();
  expect(() => normalize(source, { ...e, size: { ...e.size, unit: e.width.unit } })).toThrow();
});
test('radius and diameter mean different things, even with the same numeral', () => {
  expect(read(examples[0][1].replace('diameter', 'radius')).fields.diameter).toBe('16');
  expect(
    read(examples[0][1].replace('centered 10 mm', 'with 10 mm edge clearance')).fields.offset,
  ).toBe('14');
});
test.each([
  [examples[5][1], /center or to its rim/],
  [examples[6][1], /unit/],
  ['100 × 60 plate with four 8 mm diameter holes centered 10 mm from edges', /units/],
  ['100 mm × 60 plate with four 8 mm diameter holes centered 10 mm from edges', /units/],
  ['100 × 60 mm plate with four 8 mm diameter holes centered 10 from edges', /unit/],
  ['100 × 60 mm plate, four 8 mm holes centered 10 mm from the edge', /diameter or a radius/],
  ['100 × 60 mm plate, 4 holes, Ø8 mm, offset 10 mm', /center or to its rim/],
  ['100 × 60 mm plate, four holes, radius 8 mm diameter, center offset 10 mm', /diameter or a radius/],
  [
    '100 × 60 mm plate with four 8 mm diameter holes centered 10 mm edge clearance',
    /center or to its rim/,
  ],
  ['100 × 60 mm plate with 6 holes, diameter 8 mm, center offset 10 mm', /four holes/],
  ['100 × 60 mm plate with three 8 mm diameter holes centered 10 mm from the edge', /four holes/],
  ['100 × 60 mm plate with one 8 mm diameter hole centered 10 mm from the edge', /four holes/],
  ['100 × 60 mm plate, 4 holes, diameter -8 mm, center offset 10 mm', /negative/],
  ['100 × 60 mm plate, 4 holes, diameter 8 mm, center offset 10 mm and 12 mm', /one value/],
  ['100 × 60 mm plate, 4 slots, diameter 8 mm, center offset 10 mm', /rectangle/],
  ['', /describe/],
] as const)('asks instead of guessing: %s', (s, pattern) => {
  const result = extract(s);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.questions.join(' ')).toMatch(pattern);
});
