// @vitest-environment jsdom
import { test, expect } from 'vitest';
import { localExtractor } from '../src/extractor';
import { examples } from '../src/fixtures';
import { makeFile } from '../src/export';

function files(s: string) {
  const r = localExtractor.extract(s);
  if (!r.ok) throw Error(r.questions.join(' '));
  return { svg: makeFile('svg', s, r, r.fields), json: JSON.parse(makeFile('json', s, r, r.fields)) };
}

test('parse actual SVG XML: one rectangle, four circular holes, millimeter coordinates, offsets, gap and labels', () => {
  const { svg } = files(examples[0][1]);
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  const root = doc.documentElement;
  expect(root.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(root.getAttribute('viewBox')).toBe('-15 -15 130 90');
  expect(root.getAttribute('width')).toBe('130mm');
  expect(root.getAttribute('height')).toBe('90mm');
  const attrs = (el: Element, names: string[]) =>
    names.map((k) => {
      expect(el.hasAttribute(k)).toBe(true);
      return Number(el.getAttribute(k));
    });
  expect(doc.querySelectorAll('rect')).toHaveLength(1);
  const plate = doc.querySelector('rect')!;
  expect(attrs(plate, ['x', 'y', 'width', 'height'])).toEqual([0, 0, 100, 60]);
  const circles = Array.from(doc.querySelectorAll('circle'), (c) => attrs(c, ['cx', 'cy', 'r']));
  expect(circles).toEqual([
    [10, 10, 4],
    [90, 10, 4],
    [10, 50, 4],
    [90, 50, 4],
  ]);
  for (const [x, y, r] of circles) expect(Math.min(x, 100 - x, y, 60 - y) - r).toBe(6);
  expect(doc.querySelectorAll('#holes[transform],circle[transform],rect[transform]')).toHaveLength(0);
  expect(Array.from(doc.querySelectorAll('text'), (el) => el.textContent)).toEqual([
    '100',
    '60',
    '10',
    '10',
    '4× Ø8',
  ]);
});
test('exact fractional-inch representation of the proof plate exports identical SVG and geometry', () => {
  const metric = files(examples[0][1]);
  const inches = files(
    '500/127 × 300/127 in plate, diameter 40/127 in holes, center offset 50/127 in.',
  );
  expect(inches.svg).toEqual(metric.svg);
  expect(inches.json.geometry).toEqual(metric.json.geometry);
});
test('decimal inches, inch marks and direct metric inputs agree exactly', () => {
  const decimal = files(examples[4][1]);
  const marks = files('4" x 2.5" plate, four holes, diameter .25", center offset .5"');
  const metric = files('101.6 x 63.5 mm plate, 4 holes, 6.35 mm diameter, center offset 12.7 mm');
  expect(decimal.svg).toBe(metric.svg);
  expect(marks.svg).toBe(metric.svg);
  expect(decimal.json.geometry.edgeGap).toBe('9.525');
});
test('JSON keeps original evidence separate from current millimeter values', () => {
  const s = examples[0][1],
    r = localExtractor.extract(s);
  if (!r.ok) throw Error('fixture');
  const file = JSON.parse(makeFile('json', s, r, { ...r.fields, offset: '12' }));
  expect(file.units).toBe('mm');
  expect(file.evidence.distance.phrase.text).toBe('centered 10 mm');
  expect(file.extractedMM.offset).toBe('10');
  expect(file.editsMM).toEqual({ offset: '12' });
  expect(file.geometry.centers[3]).toEqual(['88', '48']);
  expect(file.geometry.edgeGap).toBe('8');
});
test.each(['svg', 'json'] as const)('rejects stale and unresolved input at the %s boundary', (type) => {
  const s = examples[0][1],
    r = localExtractor.extract(s);
  if (!r.ok) throw Error('fixture');
  expect(() => makeFile(type, s + '!', r, r.fields)).toThrow();
  expect(() => makeFile(type, '', localExtractor.extract(''), r.fields)).toThrow();
});
