import { api } from './api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export const QUESTION_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const QUESTION_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const questionImageSrc = (fileName: string) => `${new URL(API_BASE).origin}/api/uploads/questions/${fileName}`;

export function uploadQuestionImage(file: File): Promise<{ imageFile: string }> {
  if (!QUESTION_IMAGE_TYPES.includes(file.type)) return Promise.reject(new Error('Faqat PNG, JPG, GIF yoki WEBP rasm yuklash mumkin'));
  if (file.size > QUESTION_IMAGE_MAX_BYTES) return Promise.reject(new Error('Rasm hajmi 5 MB dan oshmasligi kerak'));
  const body = new FormData();
  // Ctrl+V bilan qo'yilgan rasmning nomi bo'lmasligi mumkin — kengaytmani turidan olamiz.
  body.set('file', file, file.name && /\.[a-z]+$/i.test(file.name) ? file.name : `rasm.${file.type.split('/')[1].replace('jpeg', 'jpg')}`);
  return api<{ imageFile: string }>('/admin/question-images', { method: 'POST', body });
}
