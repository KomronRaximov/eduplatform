'use client';

import { useEffect, useRef, useState } from 'react';
import { QUESTION_IMAGE_TYPES, questionImageSrc, uploadQuestionImage } from '../lib/question-image';
import { Icon } from './icons';

/**
 * Savol yoki variant rasmi (talaba va o'qituvchi uchun). `link` bo'lsa bosilganda to'liq o'lchamda ochiladi;
 * variant ichida link bo'lmaydi — u yerda bosish javobni tanlashi kerak.
 */
export function QuestionImage({ file, className = 'max-h-80', wrapperClassName = 'mt-4', link = true }: { file?: string | null; className?: string; wrapperClassName?: string; link?: boolean }) {
  if (!file) return null;
  const src = questionImageSrc(file);
  const image = <img src={src} alt="Ilova qilingan rasm" className={`max-w-full rounded-xl border border-slate-200 bg-white object-contain ${className}`} />;
  return link ? <a href={src} target="_blank" rel="noreferrer" className={`block w-fit max-w-full ${wrapperClassName}`}>{image}</a> : <span className={`block w-fit max-w-full ${wrapperClassName}`}>{image}</span>;
}

// Faqat rasm bo'lsa ushlaymiz: Word'dan matn ko'chirilganda ham rasm bo'lishi mumkin, u holda matn qo'yilsin.
const pastedImage = (event: ClipboardEvent) => {
  const data = event.clipboardData;
  return !event.defaultPrevented && data && !data.getData('text/plain') ? Array.from(data.files).find(item => item.type.startsWith('image/')) : undefined;
};

/**
 * O'qituvchi uchun: rasm tanlash yoki Ctrl+V bilan joylashtirish.
 * To'liq ko'rinish savol uchun (butun formadagi Ctrl+V), `compact` — variant uchun:
 * Ctrl+V faqat `data-paste-root` belgilangan variant qatori ichida ishlaydi va savol rasmidan oldin ushlanadi.
 */
export function QuestionImagePicker({ value, onChange, compact = false }: { value: string | null; onChange: (file: string | null) => void; compact?: boolean }) {
  const root = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const upload = async (file: File) => {
    setError(''); setBusy(true);
    try { onChange((await uploadQuestionImage(file)).imageFile); } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const uploadRef = useRef(upload); uploadRef.current = upload;
  useEffect(() => {
    const scope = root.current?.closest(compact ? '[data-paste-root]' : 'form'); if (!scope) return;
    const onPaste = (event: Event) => { const file = pastedImage(event as ClipboardEvent); if (file) { event.preventDefault(); uploadRef.current(file); } };
    scope.addEventListener('paste', onPaste); return () => scope.removeEventListener('paste', onPaste);
  }, [compact]);
  const fileInput = <input ref={input} type="file" className="sr-only" accept={QUESTION_IMAGE_TYPES.join(',')} onChange={event => { const file = event.target.files?.[0]; if (file) upload(file); }} />;

  if (compact) return <div ref={root}>
    {value
      ? <div className="mt-1.5 flex items-start gap-2"><img src={questionImageSrc(value)} alt="Variant rasmi" className="max-h-24 min-w-0 rounded-lg border border-slate-200 bg-white object-contain" /><button type="button" className="text-slate-400 hover:text-rose-600" onClick={() => onChange(null)} aria-label="Variant rasmini olib tashlash"><Icon name="close" className="h-4 w-4" /></button></div>
      : <label className={`mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-400 transition hover:text-violet-600 ${busy ? 'pointer-events-none opacity-60' : ''}`} title="Rasm tanlang yoki shu variant maydonida Ctrl+V bosing">{fileInput}<Icon name="paperclip" className="h-3.5 w-3.5" />{busy ? 'Yuklanmoqda…' : 'Rasm'}</label>}
    {error && <p className="mt-1 text-[11px] font-semibold text-rose-600">{error}</p>}
  </div>;

  return <div ref={root} className="mt-4">
    <p className="label">Rasm (ixtiyoriy)</p>
    {value
      ? <div className="mt-1.5 flex items-start gap-3 rounded-xl border border-slate-200 p-2"><img src={questionImageSrc(value)} alt="Savol rasmi" className="max-h-40 min-w-0 flex-1 rounded-lg object-contain" /><button type="button" className="text-slate-400 hover:text-rose-600" onClick={() => onChange(null)} aria-label="Rasmni olib tashlash"><Icon name="close" className="h-5 w-5" /></button></div>
      : <label className={`mt-1.5 flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-center text-xs text-slate-500 transition hover:border-violet-400 hover:bg-violet-50/40 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          {fileInput}
          <span className="font-semibold text-violet-700">{busy ? 'Yuklanmoqda…' : 'Rasm tanlash'}</span><span>PNG, JPG, GIF, WEBP · 5 MB gacha · yoki Ctrl+V bilan joylashtiring</span>
        </label>}
    {error && <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>}
  </div>;
}
