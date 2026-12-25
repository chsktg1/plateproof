export const examples = [
  [
    'Standard plate',
    'A 100 × 60 mm mounting plate with four 8 mm diameter holes centered 10 mm from adjacent edges.',
  ],
  ['Edge overhang', '100 × 60 mm plate with 4 holes, diameter 8 mm, center offset 3 mm.'],
  [
    'Overlapping holes',
    '100 × 60 mm plate with four 8 mm diameter holes centered 27 mm from adjacent edges.',
  ],
  ['Radius & clearance', '100 × 60 mm plate with four holes of radius 4 mm and 6 mm edge clearance.'],
  ['Inch dimensions', '4 × 2.5 in plate with 4 holes, diameter 0.25 in, center offset 0.5 in.'],
  ['Ambiguous offset', '100 × 60 mm plate with four 8 mm diameter holes 10 mm from the edges.'],
  ['Missing unit', '100 × 60 mm plate with 4 holes, diameter 8, center offset 10 mm.'],
] as const;
