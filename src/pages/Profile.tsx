import { usePerson } from '../app/portal';
import { useUi } from '../app/ui';
import { Avatar, Row } from '../components/ui';
import { ProfileDialog } from '../dialogs/ProfileDialog';
import { age } from '../domain';
import { dateText, LONG_DATE, nf, niceDate } from '../lib/format';

function heightText(cm: number) {
  const inches = Math.round(cm / 2.54);
  return `${nf(cm, 1)} cm (${Math.floor(inches / 12)} ft ${inches % 12} in)`;
}

export default function Profile() {
  const { me: p, kg, targets: T, ownProfiles, selectPerson, readOnly } = usePerson();
  const { openDialog } = useUi();
  const years = age(p.dob);
  return (
    <>
      <div className="head">
        <Avatar name={p.name} />
        <h1>{p.name}</h1>
        {!readOnly && (
          <button type="button" className="end" onClick={() => openDialog(<ProfileDialog profile={p} />)}>
            Edit profile
          </button>
        )}
      </div>
      <div className="cols eq">
        <ul className="rows card">
          <Row label="Age" value={years != null && `${years} (born ${dateText(p.dob!, LONG_DATE)})`} />
          <Row label="Gender" value={p.gender} />
          <Row label="Height" value={p.height && heightText(p.height)} />
          <Row label="Current weight" value={kg && nf(kg, 1) + ' kg'} />
          <Row label="Target weight" value={p.targetWeight && p.targetWeight + ' kg'} />
          <Row label="Target date" value={p.targetDate && niceDate(p.targetDate, LONG_DATE)} />
          <Row label="Body type" value={p.bodyType} />
          <Row label="Fitness level" value={p.level} />
          <Row label="Primary goal" value={p.primaryGoal} />
          <Row label="Overall goals" value={p.goals?.join(', ')} />
          <Row label="Activity level" value={p.activity} />
          <Row label="Medical considerations" value={p.medical} />
        </ul>
        <div className="card stk">
          <h2>Daily targets</h2>
          <ul className="rows">
            {!!T.kcal && <Row label="Calories" value={nf(T.kcal) + ' kcal'} />}
            {!!T.protein && (
              <>
                <Row label="Protein" value={T.protein + ' g'} />
                <Row label="Carbs" value={T.carbs + ' g'} />
                <Row label="Fat" value={T.fat + ' g'} />
                <Row label="Fibre" value={T.fibre + ' g'} />
              </>
            )}
            <Row label="Water" value={T.water + ' litres'} />
            <Row label="Steps" value={nf(T.steps)} />
            <Row label="Sleep" value={T.sleep + ' h'} />
          </ul>
          <p className="sm">
            {T.minor
              ? 'Calorie targets are left out for anyone under 18.'
              : 'Worked out from your profile with the Mifflin-St Jeor formula. These are general estimates, not medical advice.'}{' '}
            Edit your profile to set your own.
          </p>
          <h2 style={{ marginTop: 12 }}>Profiles in this account</h2>
          <ul className="rows">
            {ownProfiles.map((q) => (
              <li key={q.id}>
                <Avatar name={q.name} />
                <b className="t">{q.name}</b>
                <button type="button" disabled={q.id === p.id} onClick={() => selectPerson(q.id)}>
                  {q.id === p.id ? 'Viewing' : 'Switch'}
                </button>
              </li>
            ))}
          </ul>
          {!readOnly && (
            <div>
              <button type="button" onClick={() => openDialog(<ProfileDialog />)}>
                Add a person
              </button>
            </div>
          )}
          <p className="sm">
            Add someone here only if they will not sign in themselves, such as a child. Your data is visible to you and
            the family admin, nobody else.
          </p>
        </div>
      </div>
    </>
  );
}
