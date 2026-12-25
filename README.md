# PlateProof

Turn a short part request into a checked 2D drawing of one rectangular plate with four identical corner holes. Inspect the original measurements, change the normalized dimensions and download SVG or JSON only when the current geometry passes. The bundled app runs entirely on your machine.

## Run the included build offline

Install Node.js 20 or newer first if necessary. With Node available, **no package installation, model download, accounts, keys or network access are needed** for the bundled demo.

```sh
unzip plateproof.zip
cd plateproof
node serve.mjs
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Stop with Ctrl+C. `npm start` invokes the same script. Keep `dist/` beside `serve.mjs`; opening index.html directly is not supported. The production server uses Node built-ins, binds IPv4 loopback only, serves only the built assets and denies browser network connections with a content security policy. The font is bundled.

## One-minute walkthrough

1. Start on **Standard plate**. Open **Source phrases** to see which text supplied each number, then **Hole centers** to see the coordinate list. Try both downloads.
2. Change **Center offset** from 10 to 3 in the dimensions panel. Do not click Generate again. The exterior circular segments turn bright red. The 1 mm overhang disables both downloads. **Reset** restores the last parsed measurements.
3. Choose **Examples → Radius & clearance**. Radius 4 mm and clearance 6 mm produce the same drawing as diameter 8 mm and center offset 10 mm.
4. Choose **Ambiguous offset**. Replace “10 mm from the edges” with “centered 10 mm from the edges” and press **Generate drawing** (or Ctrl/Cmd+Enter). **Missing unit** likewise requires an explicit unit. The old drawing cannot be exported while the request is dirty.
5. Try **Overlapping holes**. An ample edge gap does not guarantee separation between holes. Try **Inch dimensions** to inspect the metric conversion.

![Checked standard plate in the local app](docs/standard.png)

![Offset 3 mm: 1 mm overhang, blocked exports and highlighted segments](docs/overhang.png)

The grid and dimension controls affect only the screen. Zoom and drag to pan, use Fit to recenter or expand the view and press Escape to return. The dot grid is not a measurement scale. All drawings export with dimensions.

## Accepted language and the model substitution

The proposed structured-output model call is replaced with a deterministic, bounded English parser. No model or API client is present. All seven examples in `src/fixtures.ts` are synthetic strings, not precomputed geometry; examples go through the same parser as typed input.

- Use one width × height pair (`x`, `×` or `by`). A trailing unit in `100 × 60 mm` scopes to both numbers. Outside the pair, each measurement needs its own unit. Supported units include mm, cm, in, inch marks and common spelled-out equivalents.
- Give one labeled size (diameter, Ø or radius) and one common distance (center offset or edge clearance). Use a decimal point or a simple positive-denominator fraction, not mixed fractions, scientific notation or decimal commas. The topology is fixed at four holes even if the count is omitted. Explicit incompatible counts are unsupported.
- Example: `100 x 60 mm plate with four holes, radius 4 mm, edge clearance 6 mm.` A bare “10 mm from edges” does not establish whether it refers to the rim or the center. The UI asks for a rewrite instead of assuming either.
- This is not general language understanding. Unusual syntax can fail or be misinterpreted; unrecognized adjectives may be ignored. Review the source phrases and effective dimensions. The parser has an 800-character limit. The checker accepts widths, heights and diameters from 0.001 to 1,000,000 mm; the offset field accepts 0 to 1,000,000 mm before geometry checks. A zero offset fails the edge test.

**Swap point:** `App` accepts an `Extractor` with `extract(source): Result` in `src/extractor.ts`. A replacement should produce only the strict Zod `extraction` payload (number, unit and phrase spans, size/offset semantics, optional count) or clarification questions. Pass that payload through `normalize(source, raw)`, never directly to rendering. It checks quotations against exact JavaScript [start, end) indices, distinct number locations and unit attachment. These checks cannot prove the intended meaning of a phrase. An asynchronous provider would also need an async submit adapter, pending/error handling and a stale-response check; keep downloads disabled until it resolves. No such provider is configured. Even after a swap, conversion and validation stay local and manual edits must not invoke extraction.

## Architecture and invariants

| File | Responsibility |
| --- | --- |
| `src/extractor.ts` | Recognize measurement tokens and their neighboring markers; verify evidence with Zod; convert units and semantics with decimal.js. |
| `src/geometry.ts` | Pure validation and geometry in decimal millimeters. No React, parser calls, network or rendering decisions. |
| `src/drawing.ts` | One SVG generator for preview and export. A clipped overlay marks overhangs on invalid previews. No request prose enters the XML. |
| `src/export.ts` | Reject stale or unresolved requests and recompute validation from current fields at file creation. Download locally with a Blob URL. |
| `src/App.tsx` | React session state: draft request, last extraction, field overrides, questions, controls and accessible status. No saved history. |
| `serve.mjs` | Static localhost server for the included build. No API endpoints, user storage, analytics or telemetry. |

The plate origin is its top left, x increases right and y increases down. Let width be W, height H, diameter D, radius R = D/2 and center offset O. A clearance C becomes O = C + R. An inch converts to 25.4 mm. Once extracted, the four editable fields are independent: editing diameter preserves the current center offset, not the original rim clearance. Generate again to discard edits and re-read the request.

```text
centers  = (O, O), (W - O, O), (O, H - O), (W - O, H - O)
edge gap = min(O, W - O, H - O) - R
hole gap = min(abs(W - 2O), abs(H - 2O)) - D
```

For this Cartesian pattern, the shortest center distance always occurs on a row or column; a diagonal cannot be shorter. The checker separately rejects offsets beyond either midline, where the intended corners would swap. Both gaps must be strictly positive: tangency is deliberately rejected, not treated as a machining tolerance. Negative edge gap means overhang; negative hole gap means overlap.

The decimal context uses 64 significant digits; source measurements are normalized to at most 24 decimal places in mm, with up to 25 decimal places accepted in manually edited fields. Decimal strings preserve precision in JSON. Very long on-screen labels can use ≈, and visual layout uses JavaScript numbers. Validation uses the full normalized decimals, not label text. Highly elongated plates and tiny features can make labels crowded or holes difficult to see.

### Outputs

- **SVG:** Dimensioned illustration, not a toolpath. The root includes annotation margins; the standard sheet is 130 × 90 mm. The actual `rect#plate` starts at (0,0) and measures 100 × 60 mm. Four `circle` elements inside `#holes` carry exact cx, cy and r in millimeter coordinates. Center marks and arrows are paths. Holes are drawn as circles, not Boolean cutouts.
- **JSON:** `plateproof/v1` includes the request, original spans, extracted values, changed fields, current centers and signed gaps. The original request is included in this local download; do not share it unintentionally. Refreshing the page clears session edits.

## Rebuild and verify

Building from source needs npm and a populated cache or registry access for dependency installation. It is separate from running the included build. From the extracted project directory:

```sh
npm ci --no-audit --no-fund
npm run build && npm test
npm run build && npm test
```

For development, `npm run dev` serves [http://127.0.0.1:5173/](http://127.0.0.1:5173/) with Vite. The build script runs `tsc --noEmit && vite build`; the test script runs `vitest run`. Use the included production server for the offline demo.

### Recorded sandbox verification

Node 20.20.2, npm 10.8.2, Vite 6.4.6, Vitest 3.2.6. The clean install added 119 packages and reported a deprecation warning for whatwg-encoding@3.1.1. Both passes used `npm run build && npm test && sha256sum dist/index.html dist/assets/*`. Vite times are its reported bundle durations, not total shell times.

| Pass | Type check | Vite build | Vitest | Failures |
| --- | --- | --- | --- | --- |
| 1 | Passed | 1,593 modules, 2.35 s | 4 files, 62/62 passed, 3.09 s | 0 |
| 2 | Passed | 1,593 modules, 2.25 s | 4 files, 62/62 passed, 2.98 s | 0 |

All four output hashes matched between runs. JavaScript bundle SHA-256: `c3ac31ce847c26fb250b4b3e6ff96de35717cf37c65325d22b724cbe4dd70f83`.

| What was checked | Observed or asserted result |
| --- | --- |
| Standard 100 × 60 mm, Ø8, offset 10 | Centers (10,10), (90,10), (10,50), (90,50); radius 4 mm, edge gap 6 mm, nearest hole gap 32 mm. |
| Offset 3 | Edge gap −1 mm; 1 mm overhang highlighted; SVG and JSON disabled and independently rejected. |
| Offset 27 | Vertical center spacing 6 mm, overlap 2 mm; both exports rejected. |
| Equivalent inches | 500/127 × 300/127 in, diameter 40/127 in, offset 50/127 in produced identical SVG and geometry to the standard plate. Decimal 4 × 2.5 in, diameter 0.25 in, offset 0.5 in matched 101.6 × 63.5 mm, diameter 6.35 mm, offset 12.7 mm; edge gap 9.525 mm. |
| Serialized SVG | Parsed as XML, checked root scale, rectangle, four exact circles, gaps, absence of part transforms and all five labels. |
| Independent geometry check | 480 deterministic layouts checked against distances to every edge and all six center pairs. This loop is one test, not 480 additional tests. |
| Editing | A spy confirmed one initial extraction and zero extra calls on offset edit and Reset. Dirty, unresolved and invalid inputs stayed blocked. |

Test breakdown: `tests/extractor.test.ts` 34, `tests/geometry.test.ts` 18, `tests/exports.test.ts` 6, `tests/app.test.tsx` 4. UI tests use jsdom and React Testing Library. These are synthetic acceptance checks, not a general extraction accuracy benchmark.

Separate Chromium smoke check: served a clean copy of only `dist/`, `package.json` and `serve.mjs` using `npm --prefix /tmp/plateproof-smoke/plateproof start`. Inspected layouts at 1360, 810 and 375 CSS pixels wide. Tried all seven examples, invalid edit and reset, guide, grid, dimensions, expand, zoom and fit. Downloaded both files and parsed the JSON geometry and SVG rectangle and circles. No console/page errors or non-local requests were observed in that production session. This manual Playwright check is not part of the Vitest count; no cross-browser certification is claimed.

## Interview talking points and limits

- **Where does language stop?** The extractor identifies text and intent, not arithmetic or validity. Show radius versus diameter and the question for a bare offset, then show the evidence for repeated identical numbers.
- **Why validate twice?** Disabled buttons communicate state. Rechecking at serialization prevents accidental export from a stale UI path. This is local application logic, not an adversarial security boundary.
- **Why parse exported XML?** Correct in-memory centers do not prove the exported units, transforms and shapes. The test inspects the file content a downstream reader actually receives.
- **Why such narrow scope?** The layout permits exact, inspectable checks and a small independent oracle. There is no arbitrary CAD, 3D, tolerancing, material or load analysis, tooling advice, manufacturing certification or production release workflow. A positive clearance alone does not establish suitability for fabrication.

## Bookmark credit

The project brief is the PlateProof section of the supplied `bookmark-project-picks.md`. It credits [@spisallyouneed on imagining physical objects with CAD](https://twitter.com/spisallyouneed/status/2112242023805964327) and [@freeCodeCamp on language models and unit arithmetic](https://twitter.com/freeCodeCamp/status/1870152504547160505). Those are inspirations credited by the brief, not claims that either author built or endorsed PlateProof. No bookmark content is fetched by the app.

Third-party notices for bundled libraries, icons and the Manrope font are in `licenses/`.
