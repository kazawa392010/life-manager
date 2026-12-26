// ===========================================================================
// Client-side image compression (Phase 4 — "nén ảnh phía client trước khi
// upload"). Resizes to a max dimension and re-encodes as JPEG via the
// Canvas API before any photo (task evidence, vision-board images, custom
// background) ever reaches uploadEvidence/addMotivationImage/
// uploadCustomBackground — so MAX_EVIDENCE_BYTES in local.ts is rarely hit
// by a phone-camera photo in the first place.
//
// Deliberately defensive, matching this project's "không bao giờ throw"
// style already used in pushPayload.ts: if anything about this browser's
// Canvas support is missing (jsdom in tests included — there is no 2D
// canvas context there) or the encode comes back no smaller than the
// original, this returns the ORIGINAL file unchanged rather than failing
// the upload. Compression is an optimization, never a requirement.
// ===========================================================================

export interface CompressImageOptions {
  /** Longest edge after resizing, px. Default 1600 — plenty for a phone
   * photo viewed inside a modal/vision-board, far below typical camera
   * output (often 3000-4000px). */
  maxDimension?: number;
  /** JPEG quality 0-1. Default 0.8. */
  quality?: number;
}

const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_QUALITY = 0.8;

/** Pure — no DOM. Scales (width, height) down so the longer edge is at most
 * maxDimension, preserving aspect ratio. Never scales up. */
export function computeTargetDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width, height };
  const longest = Math.max(width, height);
  if (longest <= maxDimension) return { width, height };
  const scale = maxDimension / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Pure — whether a file is even worth attempting to compress: only real
 * raster photo types benefit, and an already-small file isn't worth the
 * CPU cost of a decode+re-encode round trip. */
export function shouldAttemptCompression(file: File, skipBelowBytes = 300 * 1024): boolean {
  const type = file.type.toLowerCase();
  const isCompressibleType = type === 'image/jpeg' || type === 'image/png' || type === 'image/webp';
  return isCompressibleType && file.size > skipBelowBytes;
}

const LOAD_TIMEOUT_MS = 8000;

/** Decodes `file` into an HTMLImageElement via a temporary object URL.
 * Always settles within LOAD_TIMEOUT_MS even if neither onload nor onerror
 * ever fires (observed in this project's own jsdom test environment, which
 * has no real image decoder — see tests/imageCompression.test.ts) — without
 * this, compressImageFile's "never hangs the upload" contract would be
 * false on any browser that behaves the same way for a given file. */
function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      reject(new Error('Hết thời gian chờ đọc ảnh để nén.'));
    }, LOAD_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc ảnh để nén.'));
    };
    img.src = url;
  });
}

function canvasToFile(canvas: HTMLCanvasElement, fileName: string, quality: number): Promise<File | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        resolve(new File([blob], renameToJpeg(fileName), { type: 'image/jpeg' }));
      },
      'image/jpeg',
      quality,
    );
  });
}

function renameToJpeg(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  return `${base}.jpg`;
}

/**
 * Attempts to compress an image file before upload. Always resolves (never
 * rejects) — on any failure, missing Canvas support, or a result that isn't
 * actually smaller, it resolves with the original `file` unchanged.
 */
export async function compressImageFile(file: File, options: CompressImageOptions = {}): Promise<File> {
  if (!shouldAttemptCompression(file)) return file;
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') return file;

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_QUALITY;

  try {
    const img = await loadImage(file);
    const { width, height } = computeTargetDimensions(img.naturalWidth, img.naturalHeight, maxDimension);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file; // e.g. jsdom in unit tests, or an exotic browser

    ctx.drawImage(img, 0, 0, width, height);
    const compressed = await canvasToFile(canvas, file.name, quality);
    if (!compressed || compressed.size >= file.size) return file;
    return compressed;
  } catch {
    return file;
  }
}
