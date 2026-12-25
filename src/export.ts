import { keys, type Fields, type Result } from './extractor';
import { check } from './geometry';
import { drawing } from './drawing';

export type Format = 'svg' | 'json';
export function makeFile(format: Format, source: string, result: Result, fields: Fields) {
  if (!result.ok || result.source !== source) throw Error('Generate the current request first.');
  const { geometry, errors } = check(fields);
  if (!geometry || errors.length) throw Error('Export blocked. ' + errors.join(' '));
  if (format === 'svg') return drawing(geometry);
  return JSON.stringify(
    {
      schema: 'plateproof/v1',
      units: 'mm',
      origin: 'top left; +x right, +y down',
      request: source,
      evidence: result.evidence,
      extractedMM: result.fields,
      editsMM: Object.fromEntries(
        keys.filter((k) => fields[k] !== result.fields[k]).map((k) => [k, fields[k]]),
      ),
      geometry,
    },
    null,
    2,
  );
}
export function download(format: Format, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: format === 'svg' ? 'image/svg+xml' : 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plateproof.' + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
