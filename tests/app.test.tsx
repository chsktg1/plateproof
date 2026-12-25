// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../src/App';
import { localExtractor } from '../src/extractor';
import { examples } from '../src/fixtures';

afterEach(cleanup);
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const input = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const edit = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
function blocked(value: boolean) {
  expect(button('Export SVG').disabled).toBe(value);
  expect(button('Export JSON').disabled).toBe(value);
}
test('manual offset edit paints the 1 mm exterior red, blocks both actions, resets without another extraction', () => {
  const extract = vi.fn(localExtractor.extract);
  const { container } = render(<App extractor={{ extract }} />);
  expect(extract).toHaveBeenCalledTimes(1);
  blocked(false);
  expect(container.querySelector('#plate')?.getAttribute('stroke')).toBe('#205bd5');
  edit('Center offset', '3');
  expect(screen.getByRole('alert').textContent).toContain('1 mm overhang');
  expect(container.querySelector('#plate')?.getAttribute('stroke')).toBe('#cb303c');
  const outside = container.querySelector('[data-overhang-mm="1"]');
  expect(outside?.getAttribute('clip-path')).toBe('url(#outside)');
  expect(outside?.getAttribute('fill')).toBe('#e11d36');
  expect(outside?.querySelector('use')?.getAttribute('href')).toBe('#holes');
  blocked(true);
  fireEvent.click(button('Reset'));
  expect(input('Center offset').value).toBe('10');
  blocked(false);
  expect(extract).toHaveBeenCalledTimes(1);
});
test('overlap and blank edits block export; corrected fields recalculate immediately', () => {
  render(<App />);
  edit('Center offset', '27');
  expect(screen.getByRole('alert').textContent).toContain('overlap by 2 mm');
  blocked(true);
  edit('Height', '');
  blocked(true);
  edit('Height', '75');
  blocked(false);
  expect(document.querySelector('#hole-3')?.getAttribute('cy')).toBe('48');
});
test('dirty, ambiguous and missing-unit requests cannot reuse a valid drawing', () => {
  render(<App />);
  for (const [, text] of examples.slice(5)) {
    edit('Part request', text);
    blocked(true);
    fireEvent.click(button('Generate drawing'));
    expect(screen.getByRole('alert').textContent).toContain('Clarification needed');
    expect(input('Width').disabled).toBe(true);
    expect(document.querySelector('#plate')).toBeNull();
    blocked(true);
  }
  edit('Part request', examples[3][1]);
  fireEvent.click(button('Generate drawing'));
  expect(input('Center offset').value).toBe('10');
  blocked(false);
});
test('examples, source evidence and the coordinate readout are interactive', () => {
  render(<App />);
  fireEvent.click(button('Examples'));
  fireEvent.click(button('Radius & clearance'));
  fireEvent.click(screen.getByText('Source phrases'));
  expect(document.querySelector('details')?.open).toBe(true);
  expect(document.querySelectorAll('mark')).toHaveLength(5);
  fireEvent.click(screen.getByRole('button', { name: /Hole centers/ }));
  expect(screen.getByText('(90, 50)')).toBeTruthy();
  fireEvent.click(button('Toggle dimensions'));
  expect(document.querySelector('#dimensions')).toBeNull();
  fireEvent.click(button('Toggle dimensions'));
  expect(document.querySelectorAll('#dimensions text')).toHaveLength(5);
});
