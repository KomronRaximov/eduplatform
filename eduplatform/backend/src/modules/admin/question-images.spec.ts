import { mkdtempSync, writeFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { isAllowedImage, questionImageExists, questionImagesDir, QUESTION_IMAGE_NAME, removeQuestionImage } from './question-images';

describe('question images', () => {
  it.each([['rasm.png', 'image/png'], ['RASM.JPG', 'image/jpeg'], ['a.jpeg', 'image/jpeg'], ['a.gif', 'image/gif'], ['a.webp', 'image/webp']])('allows %s', (name, mime) => expect(isAllowedImage(name, mime)).toBe(true));
  it.each([['a.svg', 'image/svg+xml'], ['a.png', 'image/jpeg'], ['a.html', 'text/html'], ['png', 'image/png']])('rejects %s (%s)', (name, mime) => expect(isAllowedImage(name, mime)).toBe(false));

  it('accepts only generated file names', () => {
    expect(QUESTION_IMAGE_NAME.test('0b4f5d3e-8f1c-4a0b-9c1d-2e3f4a5b6c7d.png')).toBe(true);
    expect(QUESTION_IMAGE_NAME.test('../secret.png')).toBe(false);
    expect(QUESTION_IMAGE_NAME.test('0b4f5d3e-8f1c-4a0b-9c1d-2e3f4a5b6c7d.svg')).toBe(false);
  });

  it('checks existence and removes the file', async () => {
    const old = process.env.UPLOAD_DIR;
    process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'qimg-'));
    try {
      const name = '0b4f5d3e-8f1c-4a0b-9c1d-2e3f4a5b6c7d.png';
      expect(questionImageExists(name)).toBe(false);
      require('fs').mkdirSync(questionImagesDir(), { recursive: true });
      writeFileSync(path.join(questionImagesDir(), name), 'x');
      expect(questionImageExists(name)).toBe(true);
      await removeQuestionImage(name);
      expect(existsSync(path.join(questionImagesDir(), name))).toBe(false);
      await expect(removeQuestionImage(name)).resolves.toBeUndefined();
    } finally { process.env.UPLOAD_DIR = old; }
  });
});
