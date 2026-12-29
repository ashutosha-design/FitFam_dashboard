import { type ComponentProps, type FormEvent, type ReactNode, createContext, useContext, useRef } from 'react';
import { usePortal } from '../app/portal';
import { useRemembered } from '../app/memory';
import { useUi } from '../app/ui';

/** Shared settings for a number box. */
export const numeric = (min: number, max: number, step: number | 'any' = 'any') =>
  ({ type: 'number', inputMode: 'decimal', min, max, step }) as const;

interface Labelled {
  label: string;
  hint?: ReactNode;
  /** Class for the label around the box. */
  wrap?: string;
}
export const Field = ({ label, hint, wrap = '', ...input }: Labelled & Omit<ComponentProps<'input'>, 'className'>) => (
  <label className={`f ${wrap}`}>
    {label}
    <input {...input} />
    {hint && <small>{hint}</small>}
  </label>
);

type Option = string | [value: string | number, label: string];
export const Select = ({
  label,
  wrap = '',
  options,
  blank,
  ...select
}: Labelled & { options: Option[]; blank?: string } & Omit<ComponentProps<'select'>, 'className'>) => (
  <label className={`f ${wrap}`}>
    {label}
    <select {...select}>
      {blank && <option value="">{blank}</option>}
      {options.map((o) => {
        const [value, text] = Array.isArray(o) ? o : [o, o];
        return (
          <option key={value} value={value}>
            {text}
          </option>
        );
      })}
    </select>
  </label>
);

export const NoteBox = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) => (
  <label className="f all">
    Notes (optional)
    <textarea maxLength={500} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  </label>
);

/** A section that opens, and stays as it was left. */
export function More({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const [open, setOpen] = useRemembered('open-' + id, false);
  return (
    <details className="all" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{label}</summary>
      {children}
    </details>
  );
}

/** Runs one save at a time, so a double tap does not save twice. */
export function Form({
  onSubmit,
  ...form
}: Omit<ComponentProps<'form'>, 'onSubmit' | 'action'> & { onSubmit: (data: FormData) => unknown }) {
  const busy = useRef(false);
  return (
    <form
      {...form}
      onSubmit={async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (busy.current) return;
        busy.current = true;
        try {
          await onSubmit(new FormData(e.currentTarget));
        } finally {
          busy.current = false;
        }
      }}
    />
  );
}

const LockedContext = createContext(false);
/** A form for the open person's own data. An admin viewing someone else sees it, but cannot use it. */
export function LogForm(props: ComponentProps<typeof Form>) {
  const { readOnly } = usePortal();
  return (
    <LockedContext value={readOnly}>
      <Form {...props} inert={readOnly} />
    </LockedContext>
  );
}
export const Submit = (props: ComponentProps<'button'>) =>
  useContext(LockedContext) ? null : <button type="submit" {...props} />;

export function DialogFoot({ save, children }: { save: string; children?: ReactNode }) {
  const { closeDialog } = useUi();
  return (
    <div className="foot">
      <button type="submit" className="pri">
        {save}
      </button>
      <button type="button" onClick={closeDialog}>
        Cancel
      </button>
      {children}
    </div>
  );
}
export function CloseButton({ children = 'Close' }: { children?: ReactNode }) {
  const { closeDialog } = useUi();
  return (
    <button type="button" onClick={closeDialog}>
      {children}
    </button>
  );
}
