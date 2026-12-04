'use client';

import { useEffect, useRef, useState } from 'react';
import { QUESTION_IMAGE_TYPES, questionImageSrc, uploadQuestionImage } from '../lib/question-image';
import { Icon } from './icons';

/** Savol rasmi (talaba va o'qituvchi uchun). Bosilsa to'liq o'lchamda ochiladi. */
export function QuestionImage({ file, className = 'max-h-80' }: { file?: string | null; className?: string }) {
  if (!file) return null;
  const src = questionImageSrc(file);
  return <a href={src} target="_blank" rel="noreferrer" className="mt-4 block w-fit max-w-full"><img src={src} alt="Savolga ilova qilingan rasm" className={`max-w-full rounded-xl border border-slate-200 bg-white object-contain ${className}`} /></a>;
}

/** O'qituvchi uchun: rasm tanlash yoki Ctrl+V bilan joylashtirish. */
export function QuestionImagePicker({ value, onChange }: { value: string | null; onChange: (file: string | null) => void }) {
  const root = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const upload = async (file: File) => {
    setError(''); setBusy(true);
    try { onChange((await uploadQuestionImage(file)).imageFile); } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const uploadRef = useRef(upload); uploadRef.current = upload;
  useEffect(() => {
    const form = root.current?.closest('form'); if (!form) return;
    // Faqat rasm bo'lsa ushlaymiz: Word'dan matn ko'chirilganda ham rasm bo'lishi mumkin, u holda matn qo'yilsin.
    const onPaste = (event: ClipboardEvent) => { const data = event.clipboardData; const file = data && !data.getData('text/plain') ? Array.from(data.files).find(item => item.type.startsWith('image/')) : undefined; if (file) { event.preventDefault(); uploadRef.current(file); } };
    form.addEventListener('paste', onPaste); return () => form.removeEventListener('paste', onPaste);
  }, []);

  return <div ref={root} className="mt-4">
    <p className="label">Rasm (ixtiyoriy)</p>
    {value
      ? <div className="mt-1.5 flex items-start gap-3 rounded-xl border border-slate-200 p-2"><img src={questionImageSrc(value)} alt="Savol rasmi" className="max-h-40 min-w-0 flex-1 rounded-lg object-contain" /><button type="button" className="text-slate-400 hover:text-rose-600" onClick={() => onChange(null)} aria-label="Rasmni olib tashlash"><Icon name="close" className="h-5 w-5" /></button></div>
      : <label className={`mt-1.5 flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-center text-xs text-slate-500 transition hover:border-violet-400 hover:bg-violet-50/40 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <input ref={input} type="file" className="sr-only" accept={QUESTION_IMAGE_TYPES.join(',')} onChange={event => { const file = event.target.files?.[0]; if (file) upload(file); }} />
          <span className="font-semibold text-violet-700">{busy ? 'Yuklanmoqda…' : 'Rasm tanlash'}</span><span>PNG, JPG, GIF, WEBP · 5 MB gacha · yoki Ctrl+V bilan joylashtiring</span>
        </label>}
    {error && <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>}
  </div>;
}
