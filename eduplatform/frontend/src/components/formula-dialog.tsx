'use client';

import type { MathfieldElement } from 'mathlive';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanLatex } from '../lib/math';
import { Icon } from './icons';
import { MathText } from './math-text';

// #@ — tanlangan qism yoki oldingi son, #? — to'ldiriladigan joy, #0 — tanlangan qism.
const TEMPLATES: { label: string; insert: string; show: string }[] = [
  { label: 'Kasr', insert: '\\frac{#@}{#?}', show: '\\frac{a}{b}' },
  { label: 'Aralash son', insert: '#?\\frac{#?}{#?}', show: '2\\frac{1}{3}' },
  { label: 'Daraja', insert: '#@^{#?}', show: 'x^{n}' },
  { label: 'Indeks', insert: '#@_{#?}', show: 'a_{n}' },
  { label: 'Kvadrat ildiz', insert: '\\sqrt{#0}', show: '\\sqrt{x}' },
  { label: 'n-darajali ildiz', insert: '\\sqrt[#?]{#0}', show: '\\sqrt[n]{x}' },
  { label: 'Ko‘paytirish', insert: '\\times', show: '\\times' },
  { label: 'Bo‘lish', insert: '\\div', show: '\\div' },
  { label: 'Plyus-minus', insert: '\\pm', show: '\\pm' },
  { label: 'Kichik yoki teng', insert: '\\le', show: '\\le' },
  { label: 'Katta yoki teng', insert: '\\ge', show: '\\ge' },
  { label: 'Teng emas', insert: '\\ne', show: '\\ne' },
  { label: 'Pi', insert: '\\pi', show: '\\pi' },
  { label: 'Gradus', insert: '^{\\circ}', show: '90^{\\circ}' },
  { label: 'Modul', insert: '\\left|#0\\right|', show: '|x|' },
  { label: 'Qavs', insert: '\\left(#0\\right)', show: '(x)' },
  { label: 'Logarifm', insert: '\\log_{#?}{#?}', show: '\\log_{a}b' },
  { label: 'Burchak', insert: '\\angle', show: '\\angle' },
  { label: 'Cheksizlik', insert: '\\infty', show: '\\infty' },
  { label: 'Tizim', insert: '\\begin{cases}#?\\\\#?\\end{cases}', show: '\\begin{cases}x\\\\y\\end{cases}' },
];

type Field = MathfieldElement;

export function FormulaDialog({ open, initial, onInsert, onClose }: { open: boolean; initial: string; onInsert: (latex: string) => void; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null); const field = useRef<Field | null>(null);
  const [latex, setLatex] = useState(initial); const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false; let created: Field | null = null;
    setLatex(initial); setFailed(false);
    import('mathlive').then(({ MathfieldElement }) => {
      if (cancelled || !host.current) return;
      // Shriftlar katex.min.css dan olinadi (KaTeX_* nomlari bir xil), tovushlar kerak emas.
      MathfieldElement.fontsDirectory = null; MathfieldElement.soundsDirectory = null;
      created = new MathfieldElement();
      created.mathVirtualKeyboardPolicy = 'manual';
      created.smartFence = true;
      created.value = initial;
      created.className = 'formula-field';
      created.addEventListener('input', () => setLatex(created!.value));
      host.current.appendChild(created); field.current = created;
      setTimeout(() => created?.focus(), 50);
    }).catch(() => !cancelled && setFailed(true));
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { cancelled = true; window.removeEventListener('keydown', onKey); window.mathVirtualKeyboard?.hide(); created?.remove(); field.current = null; };
  }, [open, initial, onClose]);

  if (!open || typeof document === 'undefined') return null;
  const insert = (snippet: string) => { field.current?.executeCommand(['insert', snippet, { focus: true, format: 'latex' }]); };
  const setFromCode = (value: string) => { setLatex(value); if (field.current) field.current.value = cleanLatex(value); };
  const toggleKeyboard = () => { const keyboard = window.mathVirtualKeyboard; field.current?.focus(); if (keyboard.visible) keyboard.hide(); else keyboard.show(); };
  const result = cleanLatex(latex);

  return createPortal(<div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <div role="dialog" aria-modal="true" aria-label="Formula muharriri" className="w-full max-w-2xl rounded-[24px] bg-white p-5 shadow-2xl sm:p-6" onMouseDown={event => event.stopPropagation()}>
      <div className="flex items-start justify-between gap-4"><div><h2 className="text-lg font-bold text-slate-950">Formula muharriri</h2><p className="mt-1 text-xs leading-5 text-slate-500">Formulani pastdagi tugmalar yoki klaviatura bilan yozing. Kasr uchun <b>/</b>, daraja uchun <b>^</b> bosing.</p></div><button type="button" className="text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Yopish"><Icon name="close" /></button></div>
      <div className="mt-4 flex flex-wrap gap-1.5">{TEMPLATES.map(item => <button type="button" key={item.label} title={item.label} aria-label={item.label} onClick={() => insert(item.insert)} className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 transition hover:border-violet-300 hover:bg-violet-50"><MathText text={`$${item.show}$`} /></button>)}</div>
      <div ref={host} className="mt-4 rounded-xl border-2 border-violet-200 bg-white px-2 py-1 focus-within:border-violet-500" />
      {failed && <p className="mt-2 text-sm text-rose-600">Formula muharririni yuklab bo‘lmadi. LaTeX kodini pastga yozishingiz mumkin.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" className="btn-secondary min-h-9 px-3 py-1.5 text-xs" onClick={toggleKeyboard}>⌨ Matematik klaviatura</button></div>
      <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" open={failed}><summary className="cursor-pointer text-xs font-semibold text-slate-600">LaTeX kodi (MathType yoki boshqa joydan ko‘chirib qo‘yish uchun)</summary>
        <textarea className="input mt-2 font-mono text-xs" rows={2} value={latex} onChange={event => setFromCode(event.target.value)} placeholder="\frac{1}{2}+\frac{1}{3}" spellCheck={false} />
        <p className="mt-1 text-[11px] leading-4 text-slate-400">MathType’da: Preferences → Cut and Copy Preferences → “MathML or TeX” → “LaTeX 2.09 and later”. Keyin formulani nusxalab shu yerga yoki yuqoridagi maydonga qo‘ying.</p>
      </details>
      <div className="mt-5 flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={onClose}>Bekor qilish</button><button type="button" className="btn-primary" disabled={!result && !initial} onClick={() => onInsert(result)}><Icon name="check" className="h-4 w-4" />{initial ? 'Saqlash' : 'Qo‘shish'}</button></div>
    </div>
  </div>, document.body);
}
