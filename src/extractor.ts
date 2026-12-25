import { z } from 'zod';
import Decimal from 'decimal.js';

export const keys = ['width', 'height', 'diameter', 'offset'] as const;
export type Key = (typeof keys)[number];
export type Fields = Record<Key, string>;
export const labels: Record<Key, string> = {
  width: 'Width',
  height: 'Height',
  diameter: 'Hole diameter',
  offset: 'Center offset',
};

const span = z
  .object({
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    text: z.string().min(1),
  })
  .strict();
type Span = z.infer<typeof span>;
const measurement = z.object({ number: span, unit: span, phrase: span }).strict();
export const extraction = z
  .object({
    width: measurement,
    height: measurement,
    size: measurement,
    distance: measurement,
    sizeKind: z.enum(['diameter', 'radius']),
    distanceKind: z.enum(['center', 'clearance']),
    count: span.nullable(),
  })
  .strict();
type Extraction = z.infer<typeof extraction>;
export type Parsed = { ok: true; source: string; evidence: Extraction; fields: Fields };
export type Result = Parsed | { ok: false; questions: string[] };
export interface Extractor {
  extract(source: string): Result;
}

const D = Decimal.clone({ precision: 64 });
const unitPattern = /^(?:millimet(?:er|re)s?|mm|centimet(?:er|re)s?|cm|inches|inch|in|["″])$/i;
const numberPattern = /^(?:\d{1,9}\/[1-9]\d{0,8}|\d{1,9}(?:\.\d{1,24})?|\.\d{1,24})$/;
const factor = (unit: string) => (/^(?:in|["″])/i.test(unit) ? '25.4' : /^c/i.test(unit) ? '10' : '1');
function mm(m: Extraction['width']) {
  const [n, den = '1'] = m.number.text.split('/');
  return new D(n).mul(factor(m.unit.text)).div(den).toDecimalPlaces(24);
}

// Untrusted extraction boundary. Never accept inferred millimeters or geometry.
export function normalize(source: string, raw: unknown): Parsed {
  const e = extraction.parse(raw);
  function match(s: Span) {
    if (s.end > source.length || source.slice(s.start, s.end) !== s.text || s.start >= s.end)
      throw Error('Evidence does not match request');
  }
  const occupied: Span[] = [];
  for (const m of [e.width, e.height, e.size, e.distance]) {
    [m.number, m.unit, m.phrase].forEach(match);
    const unitOwner = m === e.width && m.unit.start === e.height.unit.start ? e.height : m;
    if (
      !numberPattern.test(m.number.text) ||
      !unitPattern.test(m.unit.text) ||
      (m.number.start > 0 && /[\d./]/.test(source[m.number.start - 1])) ||
      /[\d/]/.test(source[m.number.end] ?? '') ||
      m.unit.start < unitOwner.number.end ||
      !/^\s*-?\s*$/.test(source.slice(unitOwner.number.end, m.unit.start)) ||
      [m.number, m.unit].some((s) => s.start < m.phrase.start || s.end > m.phrase.end) ||
      occupied.some((s) => s.start < m.number.end && m.number.start < s.end)
    )
      throw Error('Invalid measurement evidence');
    occupied.push(m.number);
  }
  if (e.count) {
    match(e.count);
    if (!/^(?:4|four)$/i.test(e.count.text)) throw Error('Unsupported count');
  }
  const diameter = mm(e.size).mul(e.sizeKind === 'radius' ? 2 : 1);
  const offset = mm(e.distance).plus(e.distanceKind === 'clearance' ? diameter.div(2) : 0);
  const fields = {
    width: mm(e.width).toFixed(),
    height: mm(e.height).toFixed(),
    diameter: diameter.toFixed(),
    offset: offset.toFixed(),
  };
  return { ok: true, source, fields, evidence: e };
}

type Token = { number: Span; unit?: Span; end: number };
function parse(source: string): Result {
  const ask = (...questions: string[]): Result => ({ ok: false, questions });
  const at = (start: number, end: number): Span => ({ start, end, text: source.slice(start, end) });
  if (!source.trim() || source.length > 800)
    return ask('Can you describe one rectangular plate and its holes in 800 characters or less?');
  if (
    /\b(?:slots?|oval|counters\w*|fillets?|chamfer\w*|hexagon\w*|triang\w*|rounded|thick\w*|asymmetric\w*|tolerance\w*|threaded|blind|without|not|except|instead)\b|[±−]|-\s*\d/i.test(
      source,
    )
  )
    return ask(
      'Can you specify only a rectangle and four symmetric round holes, without extra features or negative values?',
    );
  if (!/\bholes?\b/i.test(source))
    return ask(
      'Can you describe the four holes, their diameter or radius, and the center offset or edge clearance?',
    );
  const tokens: Token[] = [];
  const pattern =
    /(\d+\/\d+|\d*\.\d+|\d+)(?:\s*-?\s*(millimet(?:er|re)s?|centimet(?:er|re)s?|mm|cm|inches|inch|in|["″])(?=$|[^a-z]|x\s*\d))?/gi;
  for (const hit of source.matchAll(pattern)) {
    const end = hit.index + hit[0].length;
    const number = at(hit.index, hit.index + hit[1].length);
    tokens.push({ number, end, unit: hit[2] ? at(end - hit[2].length, end) : undefined });
  }
  const pairs = tokens.flatMap((a, i) => {
    const b = tokens[i + 1];
    return b && /^\s*(?:x|×|by)\s*$/i.test(source.slice(a.end, b.number.start)) ? [[a, b]] : [];
  });
  if (pairs.length !== 1)
    return ask('What are the plate dimensions? Use width × height with units, e.g. 100 × 60 mm.');
  const [w, h] = pairs[0];
  const rest = tokens.filter((t) => t !== w && t !== h);
  const words = [
    ...source.matchAll(
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a dozen)\b/gi,
    ),
  ];
  const counts = words.filter(
    (m) =>
      !/^one$/i.test(m[0]) ||
      /^\s+(?:(?:round|circular|mounting)\s+)*holes?\b|^\s+[^,;]{1,36}\bhole\b(?!\s+(?:diameter|radius|size))/i.test(
        source.slice(m.index + m[0].length),
      ),
  );
  if (counts.some((m) => !/^four$/i.test(m[0])) || counts.length > 1)
    return ask('This drawing has exactly four holes. Can you confirm that pattern?');
  let count = counts.length ? at(counts[0].index, counts[0].index + counts[0][0].length) : null;
  if (rest.length === 3) {
    const index = rest.findIndex(
      (t) =>
        !t.unit &&
        /^\s*(?:(?:round|circular|symmetric|mounting)\s+)*(?:holes?\b|[x×Ø⌀]|\d)/i.test(
          source.slice(t.end),
        ),
    );
    if (index !== -1) {
      if (count || rest[index].number.text !== '4') return ask('Can you specify exactly four holes?');
      count = rest.splice(index, 1)[0].number;
    }
  }
  if (rest.length !== 2)
    return ask(
      'What is the hole diameter or radius, and what is the common center offset or edge clearance? Give one value for each.',
    );
  if (
    [w, h, ...rest].some((t) => !numberPattern.test(t.number.text)) ||
    /\d\s+\d+\/|\d,\d/.test(source)
  )
    return ask(
      'Can you use unsigned decimals or simple fractions such as 1/2 in, with a period as the decimal point?',
    );

  // Associate markers with the immediately adjacent value, not with a global keyword.
  function classify(t: Token) {
    const i = tokens.indexOf(t);
    const left = source.slice(tokens[i - 1]?.end ?? 0, t.number.start);
    const right = source.slice(t.end, tokens[i + 1]?.number.start ?? source.length);
    const before = left.match(
      /(?:\b(diameter|dia|radius|r|cent(?:er|re)(?:s|ed|d)?(?:\s+(?:are\s+)?offset)?|edge\s+(?:clearance|gap)|clearance|gap|hole\s+rims?)\b|[ø⌀])(?:is|of|at|=|:|to|by|are|set|was|from|\s)*$/i,
    );
    const endpoint = right.match(
      /^\s*(?:offset\s+)?(?:from (?:the |each |adjacent )?(?:plate )?edges? )?to (?:the )?(?:hole )?(centers?|centres?|rims?)\b/i,
    );
    const after = right.match(
      /^\s*[-]?\s*(?:(?:hole|in|of|minimum)\s+)*(diameter|dia|radius|cent(?:er|re)(?:s|ed|d)?(?:\s+offset)?|edge\s+(?:clearance|gap)|clearance|gap)\b/i,
    );
    const kind = (s: string) =>
      /^r/i.test(s)
        ? 'radius'
        : /^(?:d|[ø⌀])/i.test(s)
          ? 'diameter'
          : /^cent/i.test(s)
            ? 'center'
            : 'clearance';
    const a = before && kind(before[1] ?? before[0].trim());
    const b = after && kind(after[1]);
    // "8 mm diameter holes centered 10 mm": the verb belongs to 10.
    const suffix = endpoint
      ? /^rim/i.test(endpoint[1])
        ? 'clearance'
        : 'center'
      : after && !/^(?:cent(?:ered|red)|cent(?:er|re)s)$/i.test(after[1])
        ? b
        : null;
    const conflict = a && suffix && a !== suffix;
    const start = before ? t.number.start - before[0].length : t.number.start;
    const end = t.end + (endpoint?.[0].length ?? (suffix && after ? after[0].length : 0));
    return { t, kind: conflict ? 'conflict' : a || suffix, phrase: at(start, end) };
  }
  const classified = rest.map(classify);
  const size = classified.find((c) => c.kind === 'diameter' || c.kind === 'radius');
  const dist = classified.find((c) => c.kind === 'center' || c.kind === 'clearance');
  const issues: string[] = [];
  if (!h.unit)
    issues.push(
      'What units apply to the plate? Write both units or put one after the pair, e.g. 100 × 60 mm.',
    );
  for (const t of rest)
    if (!t.unit)
      issues.push(
        'Which unit applies to “' +
          t.number.text +
          '” at character ' +
          (t.number.start + 1) +
          '? Add mm, cm or in.',
      );
  if (
    !size ||
    classified.some((c) => c.kind === 'conflict') ||
    (/\b(?:diameter|dia)\b|[ø⌀]/i.test(source) && /\bradius\b/i.test(source))
  )
    issues.push('Is the hole size a diameter or a radius? Label it explicitly, e.g. 8 mm diameter.');
  if (!dist || (/\b(?:clearance|gap)\b/i.test(source) && /\bcent(?:er|re)/i.test(source)))
    issues.push(
      'Is the distance measured to the hole center or to its rim? Write “center offset 10 mm” or “edge clearance 10 mm”.',
    );
  if (issues.length || !size || !dist) return ask(...issues);
  const pair = at(w.number.start, h.end);
  try {
    return normalize(source, {
      width: { number: w.number, unit: w.unit ?? h.unit, phrase: pair },
      height: { number: h.number, unit: h.unit, phrase: pair },
      size: { number: size.t.number, unit: size.t.unit, phrase: size.phrase },
      distance: { number: dist.t.number, unit: dist.t.unit, phrase: dist.phrase },
      sizeKind: size.kind,
      distanceKind: dist.kind,
      count,
    });
  } catch {
    return ask('Can you restate the four measurements with explicit units and unambiguous labels?');
  }
}
export const localExtractor: Extractor = { extract: parse };
