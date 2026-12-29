import { useMemo, useRef, useState } from 'react';
import { useRemembered } from '../../app/memory';
import { usePerson } from '../../app/portal';
import { useUi } from '../../app/ui';
import { Field, LogForm, More, NoteBox, numeric, Select, Submit } from '../../components/form';
import { Bar, DeleteButton, NutritionRow, PlanRows, Segmented } from '../../components/ui';
import { type Food, FOODS, portionOf, productAsFood, searchFoods, unitsOf } from '../../data/foods';
import { ProductDialog, ProductsDialog } from '../../dialogs/ProductDialogs';
import {
  addDays,
  canEatLess,
  type Day,
  type Days,
  type FoodQuality,
  foodScore,
  type ISODate,
  items,
  type Meal,
  type MealName,
  nutrition,
  sorted,
  sum,
  today,
} from '../../domain';
import { clock, newId, nf, niceDate, plural, text } from '../../lib/format';
import { MEALS, QUALITY } from '../../lib/options';
import { DayMark } from './DayMark';

export default function LogFood({ date }: { date: ISODate }) {
  const { me, days, kg, readOnly } = usePerson();
  const day = days[date];
  const caution = me.medical ? ' Check with your doctor first.' : '';
  return (
    <>
      {(day?.fast || canEatLess(me, kg)) && (
        <DayMark
          date={date}
          kind="fast"
          title="Fasting day"
          text={
            day?.fast
              ? `Keep drinking water, and stop if you feel unwell.${caution}`
              : 'Leaves this day out of your calorie target'
          }
        />
      )}
      <div className="cols">
        <div className="stk" style={{ gap: 16 }}>
          {!readOnly && <AddFood date={date} />}
          <div className="card stk">
            <Water date={date} />
            <Supplements date={date} />
          </div>
          <FoodNote date={date} />
        </div>
        <Eaten date={date} />
      </div>
    </>
  );
}

const mealNow = (): MealName => {
  const h = new Date().getHours();
  return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 19 ? 'Snacks' : 'Dinner';
};
/** The foods logged most often in the last 30 logged days. */
function frequent(days: Days, skip: Set<string>) {
  const count: Record<string, number> = {};
  for (const k of sorted(days).slice(-30))
    for (const m of items(days[k].meals)) if (!skip.has(m.name)) count[m.name] = (count[m.name] || 0) + 1;
  return Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name]) => name);
}

interface FoodDraft {
  query: string;
  food: Food | null;
  qty: string;
  unit: number;
  /** Nothing picked means whichever meal fits the time of day. */
  meal: MealName | null;
  time: string;
  quality: FoodQuality;
}
const BLANK: FoodDraft = { query: '', food: null, qty: '1', unit: 0, meal: null, time: '', quality: 'h' };

function AddFood({ date }: { date: ISODate }) {
  const { days, products, admin, saveDay } = usePerson();
  const { toast, openDialog } = useUi();
  const [f, setDraft] = useRemembered<FoodDraft>('food', BLANK);
  const search = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<FoodDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const foods = useMemo(
    () => [...products.filter((p) => p.name && Array.isArray(p.per)).map(productAsFood), ...FOODS],
    [products],
  );
  const results = useMemo(() => (f.food ? [] : searchFoods(foods, f.query)), [foods, f.food, f.query]);
  const usual = useMemo(() => frequent(days, new Set(products.map((p) => p.name))), [days, products]);
  const meal = f.meal ?? mealNow();
  const portion = f.food && portionOf(f.food, f.unit, +f.qty);
  const before = items(days[addDays(date, -1)]?.meals).filter((m) => m.meal === meal);

  /** Picks a food with the amount it was last logged with. */
  const choose = (food: Food) => {
    const last = sorted(days)
      .reverse()
      .flatMap((k) => items(days[k].meals))
      .find((m) => m.name === food.name);
    const unit = last ? unitsOf(food).findIndex((u) => u[0] === last.unit) : -1;
    set({
      food,
      query: food.name,
      quality: food.quality,
      unit: Math.max(0, unit),
      qty: String(unit >= 0 ? last!.qty : food.units.length ? 1 : 100),
    });
  };
  const chooseByName = (name: string) => {
    const food = foods.find((x) => x.name === name);
    if (food) choose(food);
    else toast('That food is no longer in the list.');
  };
  const step = (by: 1 | -1) => {
    const size = unitsOf(f.food!)[f.unit][1] === 1 ? 10 : 0.5;
    set({ qty: String(Math.max(size, Math.round((+f.qty + size * by) * 100) / 100)) });
  };
  const newProduct = () => openDialog(<ProductDialog name={f.food ? '' : f.query} onSaved={choose} />);

  async function add() {
    if (!f.food || !portion?.g) return;
    const id = newId();
    const entry: Meal = {
      name: f.food.name,
      qty: +f.qty,
      meal,
      time: f.time || (date === today() ? clock() : ''),
      q: f.quality,
      ...portion,
    };
    const undo = () => saveDay(date, { meals: { [id]: null } });
    if (await saveDay(date, { meals: { [id]: entry } }, `${f.food.name} added`, undo)) {
      setDraft({ ...BLANK, meal: f.meal, time: f.time });
      search.current?.focus();
    }
  }
  function copyMeal() {
    const copies = Object.fromEntries(before.map(({ id: _id, ...m }) => [newId(), m]));
    const undo = () => saveDay(date, { meals: Object.fromEntries(Object.keys(copies).map((k) => [k, null])) });
    void saveDay(date, { meals: copies }, `Copied ${before.length} ${plural(before.length, 'item')}`, undo);
  }

  return (
    <div className="card stk">
      <Segmented options={MEALS.map((m) => [m, m])} value={meal} onChange={(m) => set({ meal: m })} />
      <input
        ref={search}
        type="search"
        autoComplete="off"
        aria-label="Search foods"
        placeholder="Search roti, dal, egg, whey…"
        value={f.query}
        onChange={(e) => set({ query: e.target.value, food: null })}
      />
      {!f.food && f.query.trim() && (
        <div className="res">
          {results.map((x) => (
            <button key={x.productId ?? x.name} type="button" onClick={() => choose(x)}>
              <span>{x.name}</span>
              <small>
                {x.units[0]
                  ? `${nf((x.per[0] * x.units[0][1]) / 100)} kcal / ${x.units[0][0]}`
                  : `${nf(x.per[0])} kcal / 100 g`}
              </small>
            </button>
          ))}
          <button type="button" className="new" onClick={newProduct}>
            Not here? Add it from the label
          </button>
        </div>
      )}
      {f.food ? (
        <LogForm className="stk" onSubmit={add}>
          <div className="form">
            <label className="f">
              Quantity
              <span className="step">
                <button type="button" aria-label="Less" onClick={() => step(-1)}>
                  −
                </button>
                <input {...numeric(0.05, 5000)} required value={f.qty} onChange={(e) => set({ qty: e.target.value })} />
                <button type="button" aria-label="More" onClick={() => step(1)}>
                  +
                </button>
              </span>
            </label>
            <Select
              label="Measure"
              value={f.unit}
              onChange={(e) => set({ unit: +e.target.value })}
              options={unitsOf(f.food).map(([name, g], i) => [
                i,
                name + (g > 1 && !/\d g\)/.test(name) ? ` (${nf(g, 1)} g)` : ''),
              ])}
            />
          </div>
          <NutritionRow value={portion!} />
          <More id="food" label="Time and food quality">
            <div className="form">
              <Field
                label="Time eaten"
                type="time"
                hint="Blank means now"
                value={f.time}
                onChange={(e) => set({ time: e.target.value })}
              />
              <Select
                label="Food quality"
                options={QUALITY}
                value={f.quality}
                onChange={(e) => set({ quality: e.target.value as FoodQuality })}
              />
            </div>
          </More>
          <div className="act">
            <Submit className="pri big">Add to {meal.toLowerCase()}</Submit>
            <button
              type="button"
              className="big"
              onClick={() => {
                setDraft({ ...BLANK, meal: f.meal });
                search.current?.focus();
              }}
            >
              Cancel
            </button>
          </div>
        </LogForm>
      ) : (
        <>
          <div className="stk" style={{ gap: 8 }}>
            <b className="sm">My products</b>
            <div className="chips">
              {products
                .filter((p) => p.name)
                .map((p) => (
                  <button key={p.id} type="button" onClick={() => chooseByName(p.name)}>
                    {p.name}
                  </button>
                ))}
              <button type="button" style={{ color: 'var(--link)' }} onClick={newProduct}>
                + Add from label
              </button>
              {products.some((p) => p.name && (p._own || admin)) && (
                <button type="button" style={{ color: 'var(--link)' }} onClick={() => openDialog(<ProductsDialog />)}>
                  Edit
                </button>
              )}
            </div>
          </div>
          {usual.length > 0 && (
            <div className="stk" style={{ gap: 8 }}>
              <b className="sm">Recent</b>
              <div className="chips">
                {usual.map((name) => (
                  <button key={name} type="button" onClick={() => chooseByName(name)}>
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {before.length > 0 && (
            <div>
              <button type="button" onClick={copyMeal}>
                Same {meal.toLowerCase()} as the day before
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Water({ date }: { date: ISODate }) {
  const { days, targets, saveDay, readOnly } = usePerson();
  const saved = days[date]?.water || 0;
  // Quick taps add up here at once, and the last save settles it.
  const [tapped, setTapped] = useState<number | null>(null);
  const total = useRef<number | null>(null);
  const waiting = useRef(0);
  const litres = (tapped ?? saved) / 1000;

  const add = async (ml: number) => {
    const next = Math.max(0, (total.current ?? saved) + ml);
    total.current = next;
    setTapped(next);
    waiting.current++;
    await saveDay(date, { water: next });
    if (--waiting.current === 0) {
      total.current = null;
      setTapped(null);
    }
  };
  return (
    <>
      <div className="act sb">
        <h2>Water</h2>
        <b>
          {nf(litres, 2)} <span className="sm">/ {targets.water} L</span>
        </b>
      </div>
      <Bar value={litres / targets.water} done={litres >= targets.water} />
      {!readOnly && (
        <div className="act">
          <button type="button" onClick={() => add(250)}>
            + 250 ml
          </button>
          <button type="button" onClick={() => add(500)}>
            + 500 ml
          </button>
          <button type="button" disabled={!litres} aria-label="Remove 250 ml" onClick={() => add(-250)}>
            −
          </button>
        </div>
      )}
    </>
  );
}

function Supplements({ date }: { date: ISODate }) {
  const { days, saveDay, readOnly } = usePerson();
  const [draft, setDraft] = useRemembered('supplement-' + date, { name: '', dose: '' });
  const taken = items(days[date]?.supplements);
  return (
    <More id="supplements" label={`Supplements${taken.length ? ` (${taken.length})` : ''}`}>
      <div className="stk">
        {taken.length > 0 && (
          <ul className="rows">
            {taken.map(({ id, ...s }) => (
              <li key={id}>
                <div className="t">
                  <b>{s.name}</b>
                  <small>{[s.dose, s.time].filter(Boolean).join(', ')}</small>
                </div>
                {!readOnly && (
                  <DeleteButton
                    name={s.name}
                    onClick={() =>
                      saveDay(date, { supplements: { [id]: null } }, 'Deleted', () =>
                        saveDay(date, { supplements: { [id]: s } }),
                      )
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <LogForm
          className="form"
          onSubmit={async () => {
            const entry = {
              name: draft.name.trim(),
              dose: draft.dose.trim(),
              time: date === today() ? clock() : '',
            };
            if (await saveDay(date, { supplements: { [newId()]: entry } }, 'Supplement added'))
              setDraft({ name: '', dose: '' });
          }}
        >
          <Field
            label="Name"
            required
            maxLength={60}
            placeholder="Vitamin D"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          <Field
            label="Dose"
            maxLength={30}
            placeholder="1 tablet"
            value={draft.dose}
            onChange={(e) => setDraft({ ...draft, dose: e.target.value })}
          />
          <div>
            <Submit>Add</Submit>
          </div>
        </LogForm>
      </div>
    </More>
  );
}

function FoodNote({ date }: { date: ISODate }) {
  const { days, saveDay } = usePerson();
  const [typed, setTyped] = useRemembered<string | null>('food-note-' + date, null);
  const note = typed ?? text(days[date]?.notes?.food);
  return (
    <LogForm
      className="card stk"
      onSubmit={async () => {
        if (await saveDay(date, { notes: { food: note.trim() } }, 'Note saved')) setTyped(null);
      }}
    >
      <NoteBox value={note} placeholder="Ate out, felt bloated, skipped sugar…" onChange={setTyped} />
      <div>
        <Submit>Save note</Submit>
      </div>
    </LogForm>
  );
}

function Eaten({ date }: { date: ISODate }) {
  const { days, targets: T, saveDay, readOnly } = usePerson();
  const day: Partial<Day> = days[date] ?? {};
  const n = nutrition(day);
  const meals = items(day.meals);
  const score = date < today() && days[date] ? foodScore(days[date], T) : null;
  const left = (T.kcal ?? 0) - n.kcal;
  return (
    <div className="card stk">
      <h2>{niceDate(date)}</h2>
      {T.kcal && !day.fast ? (
        <>
          <PlanRows
            rows={[
              ['Calories', n.kcal, T.kcal, ''],
              // Without a full profile only calories have a target.
              ...(T.protein
                ? ([
                    ['Protein', n.p, T.protein, ' g'],
                    ['Carbs', n.c, T.carbs!, ' g'],
                    ['Fat', n.f, T.fat!, ' g'],
                    ['Fibre', n.fi, T.fibre!, ' g'],
                  ] as [string, number, number, string][])
                : []),
            ]}
          />
          {score != null && (
            <p className="act sb">
              <b>Day score</b>
              <b className="ds">{score}</b>
            </p>
          )}
        </>
      ) : (
        <NutritionRow value={n} />
      )}
      {day.fast ? (
        <small>Fasting day. Anything you log is saved but not judged against your target.</small>
      ) : (
        !!T.kcal && (
          <small>
            {nf(Math.abs(left))} kcal {left >= 0 ? 'left' : 'over'} of {nf(T.kcal)}
          </small>
        )
      )}
      {!meals.length && <p className="sm">No food yet.</p>}
      {MEALS.map((name) => {
        const list = meals.filter((m) => m.meal === name).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
        if (!list.length) return null;
        return (
          <div key={name}>
            <div className="act sb">
              <h3>{name}</h3>
              <span className="sm">{nf(sum(list.map((m) => +m.kcal || 0)))} kcal</span>
            </div>
            <ul className="rows">
              {list.map(({ id, ...m }) => (
                <li key={id}>
                  <div className="t">
                    {m.name}
                    <small>
                      {nf(m.qty, 2)} {m.unit}
                    </small>
                  </div>
                  <span>{nf(m.kcal)}</span>
                  {!readOnly && (
                    <DeleteButton
                      name={m.name}
                      onClick={() =>
                        saveDay(date, { meals: { [id]: null } }, 'Deleted', () => saveDay(date, { meals: { [id]: m } }))
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
