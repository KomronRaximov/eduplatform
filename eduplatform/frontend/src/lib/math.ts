/** Matn ichidagi formulalar: `$...$` — qator ichida, `$$...$$` — alohida qatorda (LaTeX). */
export type MathSegment = { kind: 'text' | 'math'; value: string; display: boolean; start: number; end: number };

const PATTERN = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

export function splitMath(text: string): MathSegment[] {
  const segments: MathSegment[] = [];
  const pattern = new RegExp(PATTERN.source, 'g');
  let last = 0; let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const start = match.index;
    if (start > last) segments.push({ kind: 'text', value: text.slice(last, start), display: false, start: last, end: start });
    const display = match[1] !== undefined;
    segments.push({ kind: 'math', value: (display ? match[1] : match[2]).trim(), display, start, end: start + match[0].length });
    last = start + match[0].length;
  }
  if (last < text.length) segments.push({ kind: 'text', value: text.slice(last), display: false, start: last, end: text.length });
  return segments;
}

/** Kursor turgan formulani topadi (formulani qayta tahrirlash uchun). */
export function mathAt(text: string, position: number): MathSegment | null {
  return splitMath(text).find(segment => segment.kind === 'math' && position > segment.start && position < segment.end) ?? null;
}

export const hasMath = (text: string) => splitMath(text).some(segment => segment.kind === 'math');

/** MathType yoki boshqa joydan ko'chirilgan LaTeX atrofidagi $, $$, \( \), \[ \] belgilarini olib tashlaydi. */
export function cleanLatex(latex: string): string {
  return latex.trim().replace(/^\$\$([\s\S]*)\$\$$/, '$1').replace(/^\$([\s\S]*)\$$/, '$1').replace(/^\\\[([\s\S]*)\\\]$/, '$1').replace(/^\\\(([\s\S]*)\\\)$/, '$1')
    .replace(/\\placeholder(\[[^\]]*\])?\{[^{}]*\}/g, '').trim();
}
