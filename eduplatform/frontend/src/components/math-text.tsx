'use client';

import katex from 'katex';
import { useMemo } from 'react';
import { splitMath } from '../lib/math';

/** Matnni formulalari bilan ko'rsatadi: `$...$` ichidagi LaTeX KaTeX orqali chiziladi.
 *  Qator ichida ham \displaystyle: maktab kasrlari mayda bo'lib qolmasin. */
export function MathText({ text, className = '' }: { text: string; className?: string }) {
  const parts = useMemo(() => splitMath(text ?? '').map(segment => segment.kind === 'text' ? segment : { ...segment, html: katex.renderToString(segment.display ? segment.value : `\\displaystyle ${segment.value}`, { displayMode: segment.display, throwOnError: false, strict: 'ignore' }) }), [text]);
  return <span className={`whitespace-pre-line ${className}`}>{parts.map((part, index) => 'html' in part
    ? <span key={index} className={part.display ? 'my-2 block overflow-x-auto' : 'math-inline'} dangerouslySetInnerHTML={{ __html: part.html }} />
    : <span key={index}>{part.value}</span>)}</span>;
}
