'use client';

import { useCallback, useRef, useState } from 'react';
import { hasMath, mathAt } from '../lib/math';
import { FormulaDialog } from './formula-dialog';
import { MathText } from './math-text';

type Props = { value: string; onChange: (value: string) => void; multiline?: boolean; placeholder?: string; required?: boolean; ariaLabel?: string };

/** Matn maydoni + "Formula" tugmasi: formula `$...$` ko'rinishida kursor turgan joyga qo'yiladi, pastda tayyor ko'rinishi chiqadi. */
export function MathInput({ value, onChange, multiline = false, placeholder, required, ariaLabel }: Props) {
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const [edit, setEdit] = useState<{ initial: string; start: number; end: number } | null>(null);
  const open = () => {
    const position = ref.current?.selectionStart ?? value.length; const end = ref.current?.selectionEnd ?? position;
    const hit = mathAt(value, position);
    setEdit(hit ? { initial: hit.value, start: hit.start, end: hit.end } : { initial: '', start: position, end });
  };
  const close = useCallback(() => setEdit(null), []);
  const insert = (latex: string) => {
    if (!edit) return;
    const piece = latex ? `$${latex}$` : '';
    onChange(value.slice(0, edit.start) + piece + value.slice(edit.end));
    const caret = edit.start + piece.length; setEdit(null);
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(caret, caret); });
  };
  const field = { ref, value, placeholder, required, 'aria-label': ariaLabel, onChange: (event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => onChange(event.target.value) };
  const button = <button type="button" onClick={open} title="Formula qo‘shish yoki kursor turgan formulani tahrirlash" className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-100"><span className="font-serif text-sm italic">∑</span>{multiline && 'Formula'}</button>;

  return <div className="min-w-0 flex-1">
    {multiline
      ? <><textarea className="input" rows={3} {...field} /><div className="mt-1.5 flex items-center gap-2">{button}<span className="text-[11px] leading-4 text-slate-400">Formulani tahrirlash uchun kursorni uning ustiga qo‘yib, tugmani bosing.</span></div></>
      : <div className="flex items-center gap-1.5"><input className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm outline-none placeholder:text-slate-400" {...field} />{button}</div>}
    {hasMath(value) && <div className={`rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 ${multiline ? 'mt-2' : 'mb-1 mt-0.5'}`}><span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Ko‘rinishi</span><MathText text={value} /></div>}
    <FormulaDialog open={!!edit} initial={edit?.initial ?? ''} onInsert={insert} onClose={close} />
  </div>;
}
