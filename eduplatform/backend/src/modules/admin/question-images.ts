import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, promises as fs } from 'fs';
import { diskStorage } from 'multer';
import * as path from 'path';
import { uploadRoot } from '../videos/video-upload';

export const QUESTION_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
// SVG ataylab qabul qilinmaydi: /api/uploads ochiq, SVG ichidagi skript o'sha domenda ishlab ketadi.
const MIME_BY_EXTENSION: Record<string, string[]> = { '.png': ['image/png'], '.jpg': ['image/jpeg'], '.jpeg': ['image/jpeg'], '.gif': ['image/gif'], '.webp': ['image/webp'] };
export const QUESTION_IMAGE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|gif|webp)$/;

export const questionImagesDir = () => path.join(uploadRoot(), 'questions');

export function isAllowedImage(originalName: string, mimeType: string): boolean {
  return MIME_BY_EXTENSION[path.extname(originalName).toLowerCase()]?.includes(mimeType) ?? false;
}

export function questionImageExists(fileName: string): boolean {
  return QUESTION_IMAGE_NAME.test(fileName) && existsSync(path.join(questionImagesDir(), fileName));
}

// Fayl o'chmasa ham baza to'g'ri qoladi: o'chirish faqat tozalash.
export async function removeQuestionImage(fileName: string | null | undefined): Promise<void> {
  if (!fileName || !QUESTION_IMAGE_NAME.test(fileName)) return;
  await fs.unlink(path.join(questionImagesDir(), fileName)).catch(() => undefined);
}

export const questionImageMulterOptions: MulterOptions = {
  storage: diskStorage({
    destination: (_req, _file, done) => { const dir = questionImagesDir(); mkdirSync(dir, { recursive: true }); done(null, dir); },
    filename: (_req, file, done) => done(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: (_req, file, done) => isAllowedImage(file.originalname, file.mimetype) ? done(null, true) : done(new BadRequestException('Faqat PNG, JPG, GIF yoki WEBP rasm qabul qilinadi'), false),
  limits: { fileSize: QUESTION_IMAGE_MAX_BYTES },
};
