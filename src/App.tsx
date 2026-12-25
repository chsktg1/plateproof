import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Braces,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Crosshair,
  Diameter,
  DraftingCompass,
  FileText,
  Grid2x2,
  Maximize,
  Minimize,
  Minus,
  MoveDiagonal,
  MoveHorizontal,
  MoveVertical,
  Plus,
  RotateCcw,
  Ruler,
  ScanLine,
  SlidersHorizontal,
  X,
  Quote,
  Focus,
} from 'lucide-react';
import { keys, labels, localExtractor, type Extractor, type Fields, type Parsed } from './extractor';
import { examples } from './fixtures';
import { check, type Geometry } from './geometry';
import { brief, drawing } from './drawing';
import { download, makeFile, type Format } from './export';

const icons = { width: MoveHorizontal, height: MoveVertical, diameter: Diameter, offset: MoveDiagonal };
const empty = { width: '', height: '', diameter: '', offset: '' };

function Guide({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={close} aria-label="Quick guide">
      <div className="row">
        <h2>Quick guide</h2>
        <button className="icon" aria-label="Close guide" onClick={close}>
          <X />
        </button>
      </div>
      <h3>Describe the plate</h3>
      <p>
        Start with width × height. Label the hole size as diameter or radius, then give one distance for
        both adjacent edges. Use mm, cm or in. A unit after the pair applies to both sides.
      </p>
      <blockquote>{examples[0][1]}</blockquote>
      <h3>Check the interpretation</h3>
      <p>
        Center offset is measured to the middle of a hole. Edge clearance is measured to its rim. The
        drawing adds the radius to clearance to find the center.
      </p>
      <h3>Try a failing edit</h3>
      <p>
        In the standard plate, change center offset from 10 to 3 mm. Each hole extends 1 mm past the
        edge. Reset to restore the parsed values.
      </p>
      <h3>Read the result</h3>
      <p>
        All values are in millimeters. The origin is the upper left. A ≈ label is shortened for display.
        JSON and SVG retain the normalized values. Export requires positive gaps with no crossed
        centers.
      </p>
      <p className="muted">
        Local rules only. One rectangle and four symmetric round holes. No tolerance, load or
        manufacturing assessment.
      </p>
    </dialog>
  );
}

function Sources({ result, fields }: { result: Parsed; fields: Fields }) {
  const e = result.evidence;
  const measures = { width: e.width, height: e.height, diameter: e.size, offset: e.distance };
  return (
    <details className="sources">
      <summary>
        <Quote />
        Source phrases
        <ChevronDown className="end" />
      </summary>
      {keys.map((k) => {
        const { phrase, number, unit } = measures[k];
        return (
          <div key={k}>
            <strong>{labels[k]}</strong> · {result.fields[k]} mm{' '}
            {fields[k] !== result.fields[k] && <b> (edited)</b>}
            <div className="snippet">
              {phrase.text.slice(0, number.start - phrase.start)}
              <mark>{number.text}</mark>
              {phrase.text.slice(number.end - phrase.start)}
            </div>
            {k === 'width' && unit.start > e.height.number.start && (
              <small>Unit shared by the dimension pair.</small>
            )}
            {k === 'diameter' && e.sizeKind === 'radius' && <small>Diameter = 2 × radius.</small>}
            {k === 'offset' && e.distanceKind === 'clearance' && (
              <small>Center offset = clearance + original radius.</small>
            )}
          </div>
        );
      })}
      {e.count && (
        <div>
          Hole count: <mark>{e.count.text}</mark>
        </div>
      )}
    </details>
  );
}

function Tool({
  name,
  children,
  run,
  pressed,
  disabled,
}: {
  name: string;
  children: ReactNode;
  run: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      onClick={run}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function Board({
  geometry: g,
  errors,
  waiting,
}: {
  geometry?: Geometry;
  errors: string[];
  waiting: string;
}) {
  const [grid, setGrid] = useState(true);
  const [dims, setDims] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [full, setFull] = useState(false);
  const [pan, setPan] = useState([0, 0]);
  const drag = useRef<number[]>([]);
  const fit = () => {
    setZoom(100);
    setPan([0, 0]);
  };
  useEffect(() => {
    fit();
  }, [g?.width, g?.height, waiting]);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false);
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [full]);
  return (
    <div className={'board' + (grid ? ' grid' : '') + (full ? ' full' : '')}>
      <span className="view">
        TOP VIEW <i /> mm
      </span>
      <div className="tools">
        <Tool name="Toggle grid" pressed={grid} run={() => setGrid(!grid)}>
          <Grid2x2 />
        </Tool>
        <Tool name="Toggle dimensions" pressed={dims} run={() => setDims(!dims)}>
          <Ruler />
        </Tool>
        <Tool
          name={full ? 'Exit expanded view' : 'Expand drawing'}
          run={() => {
            fit();
            setFull(!full);
          }}
        >
          {full ? <Minimize /> : <Maximize />}
        </Tool>
      </div>
      {g ? (
        <div
          className={'viewport' + (zoom > 100 ? ' zoomed' : '')}
          onPointerDown={(e) => {
            if (zoom <= 100) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = [e.clientX - pan[0], e.clientY - pan[1]];
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bound = (n: number, size: number) => Math.max(-size / 2, Math.min(size / 2, n));
            setPan([
              bound(e.clientX - drag.current[0], e.currentTarget.clientWidth),
              bound(e.clientY - drag.current[1], e.currentTarget.clientHeight),
            ]);
          }}
        >
          <div
            className="drawing"
            style={{
              transform: 'translate(' + pan[0] + 'px,' + pan[1] + 'px) scale(' + zoom / 100 + ')',
            }}
            dangerouslySetInnerHTML={{ __html: drawing(g, errors.length > 0, dims) }}
          />
        </div>
      ) : (
        <div className="placeholder">
          <ScanLine />
          {waiting || 'Check the highlighted dimensions.'}
        </div>
      )}
      {g && (
        <>
          <svg className="axes" viewBox="0 0 52 52" aria-hidden="true">
            <path
              d="M8 31V8H33m-3-3 3 3-3 3M5 28l3 3 3-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <text x="38" y="12">
              X
            </text>
            <text x="4" y="45">
              Y
            </text>
          </svg>
          <div className="tools zoom">
            <Tool
              name="Zoom out"
              disabled={zoom <= 50}
              run={() => {
                setZoom(zoom - 25);
                setPan([0, 0]);
              }}
            >
              <Minus />
            </Tool>
            <span>{zoom}%</span>
            <Tool name="Zoom in" disabled={zoom >= 250} run={() => setZoom(zoom + 25)}>
              <Plus />
            </Tool>
            <Tool name="Fit drawing" run={fit}>
              <Focus />
            </Tool>
          </div>
        </>
      )}
      {errors.length > 0 && g && (
        <div className="warning">
          <CircleAlert />
          {errors.join(' ')}
        </div>
      )}
    </div>
  );
}

function Readout({ g }: { g?: Geometry }) {
  const [open, setOpen] = useState(false);
  const gap = (v?: string) => (v === undefined ? 'N/A' : brief(v));
  return (
    <section className="readout">
      <div className="metrics">
        <div>
          <span>Min. edge gap</span>
          <strong title={g?.edgeGap} className={g && +g.edgeGap <= 0 ? 'red' : ''}>
            {gap(g?.edgeGap)} {g && <small>mm</small>}
          </strong>
        </div>
        <div>
          <span>Min. hole gap</span>
          <strong title={g?.holeGap} className={g && +g.holeGap <= 0 ? 'red' : ''}>
            {gap(g?.holeGap)} {g && <small>mm</small>}
          </strong>
        </div>
        <button disabled={!g} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span>Hole centers</span>
          <strong>
            <Crosshair />
            {g ? '4 points' : 'N/A'}
            <ChevronDown />
          </strong>
        </button>
      </div>
      {open && g && (
        <div className="coords">
          <p>Centers (x, y) in mm from the top left</p>
          {g.centers.map(([x, y], i) => (
            <div key={i}>
              H{i + 1}{' '}
              <code>
                ({x}, {y})
              </code>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function App({ extractor = localExtractor }: { extractor?: Extractor }) {
  const [request, setRequest] = useState<string>(examples[0][1]);
  const [parsed, setParsed] = useState(() => extractor.extract(request));
  const [fields, setFields] = useState<Fields>(() => (parsed.ok ? parsed.fields : empty));
  const [submitted, setSubmitted] = useState(request);
  const [guide, setGuide] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  const generate = (s: string) => {
    const res = extractor.extract(s);
    setMenu(false);
    setRequest(s);
    setSubmitted(s);
    setParsed(res);
    setNotice('');
    setFields(res.ok ? res.fields : empty);
  };
  const stale = submitted !== request;
  const active = parsed.ok && !stale;
  const edited = parsed.ok && keys.some((k) => fields[k] !== parsed.fields[k]);
  const { geometry, errors, bad } = active
    ? check(fields)
    : { geometry: undefined, errors: [], bad: [] };
  const valid = !!geometry && !errors.length;
  const waiting = stale
    ? 'Generate a drawing from the updated request.'
    : !parsed.ok
      ? 'Clarify the request to draw the plate.'
      : '';
  const save = (format: Format) => {
    try {
      download(format, makeFile(format, request, parsed, fields));
      setNotice(format.toUpperCase() + ' download requested.');
    } catch {
      setNotice('Export blocked. Check the current request and dimensions.');
    }
  };
  return (
    <>
      <header>
        <div className="wrap row">
          <h1>
            <DraftingCompass />
            PlateProof
          </h1>
          <span className="subtitle">Drawing workspace</span>
          <span className="local">
            <i />
            Local only
          </span>
          <button className="guide" onClick={() => setGuide(true)}>
            <BookOpen />
            Guide
          </button>
        </div>
      </header>
      <main className="wrap">
        <aside className="panel">
          <section className="part">
            <div className="row">
              <h2>
                <FileText />
                Part request
              </h2>
              <div ref={menuRef} className="menu">
                <button className="link" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                  Examples
                  <ChevronDown />
                </button>
                {menu && (
                  <div className="options">
                    {examples.map(([name, s]) => (
                      <button key={name} onClick={() => generate(s)}>
                        {name}
                        {s === request && <Check />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <textarea
              aria-label="Part request"
              spellCheck={false}
              value={request}
              maxLength={800}
              onChange={(e) => {
                setRequest(e.target.value);
                setNotice('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) generate(request);
              }}
            />
            <button className="primary" onClick={() => generate(request)}>
              <ScanLine />
              Generate drawing
            </button>
            {!stale && !parsed.ok && (
              <div className="questions" role="alert">
                <strong>Clarification needed</strong>
                {parsed.questions.map((q) => (
                  <p key={q}>{q}</p>
                ))}
              </div>
            )}
          </section>
          <section className="params">
            <div className="row">
              <h2>
                <SlidersHorizontal />
                Dimensions
              </h2>
              <button
                className="link reset"
                disabled={!active || !edited}
                onClick={() => {
                  if (parsed.ok) setFields(parsed.fields);
                  setNotice('');
                }}
              >
                <RotateCcw />
                Reset
              </button>
            </div>
            {keys.map((k) => {
              const Icon = icons[k];
              return (
                <label key={k} className="field">
                  <Icon />
                  {labels[k]}
                  {active && parsed.ok && fields[k] !== parsed.fields[k] && (
                    <span className="edit" title="Manually edited">
                      Edited
                    </span>
                  )}
                  <span className={'input' + (bad.includes(k) ? ' bad' : '')}>
                    <input
                      type="text"
                      aria-label={labels[k]}
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={35}
                      disabled={!active}
                      aria-invalid={bad.includes(k)}
                      value={active ? fields[k] : ''}
                      onChange={(e) => {
                        setFields({ ...fields, [k]: e.target.value });
                        setNotice('');
                      }}
                    />
                    mm
                  </span>
                </label>
              );
            })}
            {errors.length > 0 && (
              <div role="alert" className="issue">
                {errors.join(' ')} Export blocked.
              </div>
            )}
            {active && parsed.ok && <Sources result={parsed} fields={fields} />}
          </section>
        </aside>
        <section className="panel preview">
          <div className="row top">
            <h2>Drawing preview</h2>
            <span role="status" className={'status ' + (valid ? 'good' : active ? 'fail' : 'pending')}>
              {valid ? <CircleCheck /> : <CircleAlert />}
              {valid ? 'Valid' : active ? 'Invalid' : stale ? 'Not generated' : 'Needs input'}
            </span>
            <div className="exports">
              <button disabled={!valid} onClick={() => save('json')} aria-label="Export JSON">
                <Braces />
                JSON
              </button>
              <button className="dark" disabled={!valid} onClick={() => save('svg')}>
                <ArrowDownToLine />
                Export SVG
              </button>
            </div>
          </div>
          <Board geometry={geometry} errors={errors} waiting={waiting} />
          <Readout g={geometry} />
          <span className="sr" aria-live="polite">
            {notice}
          </span>
        </section>
      </main>
      <footer className="wrap">Geometry checks only. Not a manufacturing certification.</footer>
      {guide && <Guide close={() => setGuide(false)} />}
    </>
  );
}
