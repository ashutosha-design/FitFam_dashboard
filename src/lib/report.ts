// Excel and PDF reports. The libraries load only when someone asks for a file.
import {
  activity,
  bmi,
  type Days,
  dayStats,
  did,
  foodScore,
  type Goal,
  goalState,
  health,
  type ISODate,
  items,
  PRACTICES,
  type Profile,
  records,
  sorted,
  type Targets,
  today,
} from '../domain';

export type Sheet = [name: string, header: string[], rows: (string | number)[][]];
export interface ReportInput {
  profile: Profile;
  days: Days;
  goals: Goal[];
  targets: Targets;
  from: ISODate;
}
export function reportTables({ profile: p, days, goals, targets: tg, from }: ReportInput): Sheet[] {
  const ks = sorted(days).filter((k) => k >= from && k <= today()),
    st = ks.map((k) => [k, dayStats(days[k], tg)] as const),
    r1 = (v: number | null | undefined) => (v == null ? '' : Math.round(v * 10) / 10);
  return [
    [
      'Daily summary',
      [
        'Date',
        'Active min',
        'Intensity min',
        'Kcal burned',
        'Steps',
        'Kcal eaten',
        'Protein g',
        'Carbs g',
        'Fat g',
        'Fibre g',
        'Water L',
        'Sleep h',
        'Sleep score',
        'Resting HR',
        'Weight kg',
        'Food score',
      ],
      st.map(([k, s]) => [
        k,
        s.min,
        s.im,
        s.burned,
        s.steps ?? '',
        Math.round(s.food.kcal) || '',
        r1(s.food.p) || '',
        r1(s.food.c) || '',
        r1(s.food.f) || '',
        r1(s.food.fi) || '',
        s.water || '',
        s.sleep ? r1(s.sleep.h) : '',
        s.sleep ? s.sleep.score : '',
        s.rhr ?? '',
        s.kg ?? '',
        foodScore(days[k], tg) ?? '',
      ]),
    ],
    [
      'Workouts',
      ['Date', 'Start', 'Activity', 'Minutes', 'Intensity', 'Distance km', 'Kcal', 'Avg HR', 'Sets', 'Notes'],
      st.flatMap(([k, s]) =>
        s.workouts.map((w) => [
          k,
          w.start || '',
          activity(w.type).name,
          w.min || '',
          w.intensity || '',
          w.km || '',
          w.kcal || '',
          w.hr || '',
          items(w.sets)
            .map((x) => `${x.ex} ${x.reps || 0}${+x.kg ? ' x ' + x.kg + ' kg' : ''}`)
            .join('; '),
          w.notes || '',
        ]),
      ),
    ],
    [
      'Food',
      [
        'Date',
        'Meal',
        'Time',
        'Food',
        'Quantity',
        'Unit',
        'Grams',
        'Kcal',
        'Protein g',
        'Carbs g',
        'Fat g',
        'Fibre g',
        'Quality',
      ],
      ks.flatMap((k) =>
        items(days[k].meals)
          .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
          .map((m) => [
            k,
            m.meal,
            m.time || '',
            m.name,
            +m.qty,
            m.unit,
            Math.round(m.g),
            Math.round(m.kcal),
            r1(m.p),
            r1(m.c),
            r1(m.f),
            r1(m.fi),
            { h: 'Home-cooked', o: 'Outside', p: 'Processed' }[m.q] || '',
          ]),
      ),
    ],
    [
      'Measurements',
      ['Date', 'Weight kg', 'BMI', 'Body fat %', 'Muscle kg', 'Waist cm', 'Chest cm', 'Hip cm', 'Arm cm', 'Thigh cm'],
      ks
        .filter((k) => days[k].kg || days[k].body)
        .map((k) => {
          const b = days[k].body || {};
          return [
            k,
            days[k].kg ?? '',
            r1(bmi(days[k].kg, p.height)),
            ...(['fat', 'muscle', 'waist', 'chest', 'hip', 'arm', 'thigh'] as const).map((x) => b[x] ?? ''),
          ];
        }),
    ],
    [
      'Goals',
      ['Goal', 'Start', 'Target', 'Current', 'Target date', 'Progress %', 'Status'],
      goals.map((g) => {
        const s = goalState(g, days);
        return [g.title, s.start, s.target, r1(s.cur), g.date || '', s.pct, s.status];
      }),
    ],
    ['Records', ['Record', 'Best', 'Date'], records(days, tg).map((r) => [r.label, r.value, r.date])],
    [
      'Practice and notes',
      ['Date', 'Day type', 'Practices', 'Food note', 'Weight note', 'Sleep note'],
      ks
        .map((k) => {
          const d = days[k],
            n = d.notes || {};
          return [
            k,
            [d.rest && 'Recovery', d.fast && 'Fasting'].filter(Boolean).join(', '),
            PRACTICES.filter((q) => did(d, q.id))
              .map((q) => q.name)
              .join(', '),
            n.food || '',
            n.body || '',
            (d.sleep && d.sleep.notes) || '',
          ];
        })
        .filter((r) => r.slice(1).some(Boolean)),
    ],
  ];
}

export async function excelReport(input: ReportInput): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread');
  const sheets = reportTables(input).map(([sheet, header, rows]) => ({
    sheet,
    data: [
      header.map((value) => ({ value, fontWeight: 'bold' as const })),
      ...rows.map((r) => r.map((v) => (v === '' ? null : v))),
    ],
    columns: header.map((h, i) => ({
      width: Math.min(40, Math.max(h.length, ...rows.slice(0, 60).map((r) => String(r[i]).length)) + 2),
    })),
    stickyRowsCount: 1,
    autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: header.length } },
  }));
  return writeExcelFile(sheets).toBlob();
}

export async function pdfReport(input: ReportInput): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape' });
  const tables = reportTables(input);
  // The built-in PDF fonts only know Latin letters.
  const latin = (s: string | number) => String(s).replace(/[^\x20-\xff]/g, '?');
  let y = 18;
  doc.setFontSize(20);
  doc.text(latin(input.profile.name) + ': fitness report', 14, y);
  doc.setFontSize(11);
  doc.text(`${input.from} to ${today()}`, 14, y + 7);
  y += 14;
  const h = health(input.profile, input.days, input.goals, input.targets);
  doc.text(
    `Health score ${h.score} of 100 (${h.rank}) over the last 7 days. ` +
      h.parts.map((q) => `${q.name} ${Math.round(q.pts)}/${q.max}`).join(', '),
    14,
    y,
    { maxWidth: 265 },
  );
  y += 12;
  for (const i of [4, 5, 3, 1, 0, 6]) {
    const [name, header, rows] = tables[i];
    if (!rows.length) continue;
    if (y > 165) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(14);
    doc.text(name, 14, y);
    autoTable(doc, {
      startY: y + 3,
      head: [header],
      body: rows.map((r) => r.map(latin)),
      styles: { fontSize: 8, cellPadding: 1.6 },
      headStyles: { fillColor: [17, 18, 20] },
      didDrawPage: ({ cursor }) => {
        if (cursor) y = cursor.y + 12;
      },
    });
  }
  return doc.output('blob');
}

export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
