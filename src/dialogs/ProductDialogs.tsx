import { useRef } from 'react';
import { usePortal } from '../app/portal';
import { useUi } from '../app/ui';
import { CloseButton, DialogFoot, Field, Form, numeric, Select } from '../components/form';
import { DeleteButton } from '../components/ui';
import { type Food, FOODS, productAsFood } from '../data/foods';
import type { FoodQuality, Per100g } from '../domain';
import { newId, nf } from '../lib/format';
import { QUALITY } from '../lib/options';
import type { ProductDoc } from '../store/types';

interface ProductDialogProps {
  product?: ProductDoc;
  /** Suggested name for a new one. */
  name?: string;
  onSaved?: (food: Food) => void;
}
/** Records a product from the numbers on its label. */
export function ProductDialog({ product: old, name = '', onSaved }: ProductDialogProps) {
  const { products, save } = usePortal();
  const { toast, closeDialog } = useUi();
  const warned = useRef(false);
  /** The label's own number, worked back from what is kept per 100 g. */
  const shown = (i: number) => (old ? Math.round(((old.per[i] * old.g) / 100) * 10) / 10 : '');

  async function submit(form: FormData) {
    const s = (k: string) => String(form.get(k) ?? '').trim();
    const [kcal, p, c, f, fi] = ['kcal', 'p', 'c', 'f', 'fi'].map((k) => +s(k) || 0);
    const g = +s('g');
    const to100 = s('basis') === '100' ? 1 : 100 / g;
    const per = [kcal, p, c, f, fi].map((x) => Math.round(x * to100 * 1000) / 1000) as Per100g;
    const id = old?.id ?? newId();
    const title = s('name');
    const taken = products.some((x) => x.name === title && x.id !== id) || FOODS.some((x) => x.name === title);
    if (taken) return toast('That name is already in the list. Add the brand or flavour.');

    const expected = 4 * p + 4 * c + 9 * f;
    if (kcal > 20 && (kcal < expected * 0.6 || kcal > expected * 1.5 + 20) && !warned.current) {
      warned.current = true;
      return toast(
        `Protein, carbs and fat add up to about ${Math.round(expected)} kcal. Check the label, or save again to keep it.`,
      );
    }
    const product = { name: title, unit: s('unit'), g, per, q: s('q') as FoodQuality };
    if (!(await save(`foods/${id}`, product, 'Saved. It will be suggested from now on.'))) return;
    closeDialog();
    if (!old) onSaved?.(productAsFood({ id, ...product }));
  }

  return (
    <Form onSubmit={submit}>
      <h2 id="dlgt">{old ? 'Edit product' : 'Add a product from its label'}</h2>
      <div className="form">
        <div className="all">
          <Field
            label="Brand and product"
            name="name"
            defaultValue={old?.name ?? name}
            required
            maxLength={80}
            placeholder="Brand whey isolate, chocolate"
          />
        </div>
        <Select
          label="Label values are for"
          name="basis"
          defaultValue="serving"
          options={[
            ['serving', 'One serving'],
            ['100', '100 g'],
          ]}
        />
        <Field
          label="Serving size (g)"
          name="g"
          defaultValue={old?.g}
          required
          placeholder="33"
          {...numeric(1, 3000)}
        />
        <Field label="Serving is called" name="unit" defaultValue={old?.unit ?? 'scoop'} required maxLength={24} />
        <Field label="Calories (kcal)" name="kcal" defaultValue={shown(0)} required {...numeric(0, 5000)} />
        <Field label="Protein (g)" name="p" defaultValue={shown(1)} required {...numeric(0, 500)} />
        <Field label="Carbohydrate (g)" name="c" defaultValue={shown(2)} required {...numeric(0, 900)} />
        <Field label="Fat (g)" name="f" defaultValue={shown(3)} required {...numeric(0, 500)} />
        <Field label="Fibre (g)" name="fi" defaultValue={shown(4)} {...numeric(0, 200)} />
        <Select label="Food quality" name="q" defaultValue={old?.q ?? 'p'} options={QUALITY} />
      </div>
      <DialogFoot save={old ? 'Save' : 'Save product'} />
    </Form>
  );
}

/** Products are shared by everyone. The person who added one, or an admin, can change it. */
export function ProductsDialog() {
  const { products, admin, remove, save } = usePortal();
  const { toast, openDialog, closeDialog } = useUi();
  return (
    <>
      <h2 id="dlgt">My products</h2>
      <ul className="rows">
        {products
          .filter((p) => p.name && (p._own || admin))
          .map((p) => (
            <li key={p.id}>
              <div className="t">
                <b>{p.name}</b>
                <small>
                  {nf((p.per[1] * p.g) / 100, 1)} g protein, {nf((p.per[0] * p.g) / 100)} kcal per {p.unit}
                </small>
              </div>
              <button type="button" onClick={() => openDialog(<ProductDialog product={p} />)}>
                Edit
              </button>
              <DeleteButton
                name={p.name}
                onClick={async () => {
                  const { id, ...rest } = p;
                  if (!(await remove(`foods/${id}`))) return;
                  closeDialog();
                  toast('Product deleted. Past meals keep their values.', () => save(`foods/${id}`, rest));
                }}
              />
            </li>
          ))}
      </ul>
      <div className="act">
        <CloseButton />
      </div>
    </>
  );
}
