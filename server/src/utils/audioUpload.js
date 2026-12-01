import { extname } from 'path';

export const ALLOWED_AUDIO_EXTENSIONS = new Set(['.wav', '.webm', '.mp3', '.ogg', '.m4a', '.flac']);

export const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm',
  'video/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/flac',
  'application/octet-stream',
]);

/**
 * Shared multer fileFilter for audio uploads.
 */
export function audioFileFilter(_req, file, cb) {
  const ext = extname(file.originalname || '').toLowerCase();
  if (ALLOWED_AUDIO_EXTENSIONS.has(ext) || ALLOWED_AUDIO_MIMES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error(`Unsupported audio format: ${file.mimetype || ext}`);
    err.status = 400;
    err.code = 'INVALID_AUDIO_TYPE';
    cb(err);
  }
}
