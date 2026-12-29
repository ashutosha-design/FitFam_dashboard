const PATHS = {
  workout: 'M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11',
  food: 'M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-2 1-3 4-3 7h3v11',
  body: 'M4 4h16v16H4zM8 9a6 6 0 0 1 8 0l-3 3h-2z',
  sleep: 'M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z',
  home: 'M3 11 12 3l9 8v10h-6v-6H9v6H3z',
  log: 'M12 5v14M5 12h14',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  progress: 'M4 20V10M10 20V4M16 20v-8M21 20H3',
  goals: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  rest: 'M9 5v14M15 5v14',
  fast: 'M7 3h10M7 21h10M8 3c0 5 3 6 4 9-1 3-4 4-4 9M16 3c0 5-3 6-4 9 1 3 4 4 4 9',
  moon: 'M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19',
  tick: 'M4 13l5 5L20 6',
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
