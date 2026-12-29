import JSZip from 'jszip';
import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { sampleFamily } from '../src/data/sample';
import type { Day, Goal, Profile } from '../src/domain';
import { targets } from '../src/domain';
import { excelReport } from '../src/lib/report';

let root: Root;
beforeAll(() => {
  globalThis.scrollTo = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => root.unmount());

const page = () => document.body.textContent ?? '';
const see = (text: string) => vi.waitFor(() => expect(page()).toContain(text), { timeout: 5000 });
const click = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!.click();

it('opens every page with the sample data', async () => {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await see('Try with sample data');
  click('Try with sample data');
  await see('Asha');
  const pages = {
    'log-workout': 'Save workout',
    'log-food': 'Water',
    'log-body': 'Recent',
    'log-sleep': 'Sleep',
    'log-import': 'Choose or drop files',
    calendar: 'Best streak',
    progress: 'Source of calories',
    goals: 'Awards',
    profile: 'Daily targets',
  };
  for (const [route, text] of Object.entries(pages)) {
    location.hash = route;
    await see(text);
    expect(page(), route).not.toMatch(/NaN|undefined|Infinity/);
  }
}, 20_000);

/** jsdom's Blob cannot be read directly. */
const readBytes = (blob: Blob) =>
  new Promise<ArrayBuffer>((done) => {
    const r = new FileReader();
    r.onload = () => done(r.result as ArrayBuffer);
    r.readAsArrayBuffer(blob);
  });
it('writes a report that opens as a workbook with one sheet for each table', async () => {
  const docs = Object.entries(sampleFamily());
  const mine = <T,>(c: string) => docs.filter(([k, d]) => k.startsWith(c) && d.pid === 'demo-a').map(([, d]) => d as T);
  const profile = sampleFamily()['profiles/demo-a'] as unknown as Profile;
  const days = Object.fromEntries(mine<Day>('days/').map((d) => [d.date, d]));
  const blob = await excelReport({
    profile,
    days,
    goals: mine<Goal>('goals/'),
    targets: targets(profile, 67),
    from: '2000-01-01',
  });
  const zip = await JSZip.loadAsync(await readBytes(blob));
  expect(zip.file(/^xl\/worksheets\/sheet\d+\.xml$/)).toHaveLength(7);
});
