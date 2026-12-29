import { usePerson } from '../../app/portal';
import { Icon } from '../../components/Icon';
import type { ISODate } from '../../domain';

/** The switch that marks a whole day as recovery or fasting. */
export function DayMark({
  date,
  kind,
  title,
  text,
}: {
  date: ISODate;
  kind: 'rest' | 'fast';
  title: string;
  text: string;
}) {
  const { days, saveDay, readOnly } = usePerson();
  if (readOnly) return null;
  const on = !!days[date]?.[kind];
  const name = kind === 'rest' ? 'recovery day' : 'fasting day';
  return (
    <button
      type="button"
      className={`mark ${on ? 'on' : ''}`}
      role="switch"
      aria-checked={on}
      onClick={() =>
        saveDay(date, { [kind]: !on }, on ? `No longer a ${name}` : `Marked as a ${name}`, () =>
          saveDay(date, { [kind]: on }),
        )
      }
    >
      <Icon name={kind} />
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
      <i className="sw" />
    </button>
  );
}
