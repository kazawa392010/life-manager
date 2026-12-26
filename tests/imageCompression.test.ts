import { describe, expect, it, vi } from 'vitest';
import {
  compressImageFile,
  computeTargetDimensions,
  shouldAttemptCompression,
} from '../src/lib/imageCompression';

function makeFile(name: string, type: string, sizeBytes: number): File {
  return new File([new Uint8Array(sizeBytes)], name, { type });
}

describe('computeTargetDimensions', () => {
  it('leaves an image already under the max dimension unchanged', () => {
    expect(computeTargetDimensions(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it('downscales the longer edge to the max, preserving aspect ratio', () => {
    expect(computeTargetDimensions(4000, 2000, 1600)).toEqual({ width: 1600, height: 800 });
  });

  it('downscales a portrait image by its height when that is the longer edge', () => {
    expect(computeTargetDimensions(2000, 4000, 1600)).toEqual({ width: 800, height: 1600 });
  });

  it('never scales up', () => {
    expect(computeTargetDimensions(400, 300, 1600)).toEqual({ width: 400, height: 300 });
  });
});

describe('shouldAttemptCompression', () => {
  it('skips small files even if the type is compressible', () => {
    expect(shouldAttemptCompression(makeFile('a.jpg', 'image/jpeg', 10 * 1024))).toBe(false);
  });

  it('attempts large JPEG/PNG/WEBP files', () => {
    expect(shouldAttemptCompression(makeFile('a.jpg', 'image/jpeg', 500 * 1024))).toBe(true);
    expect(shouldAttemptCompression(makeFile('a.png', 'image/png', 500 * 1024))).toBe(true);
    expect(shouldAttemptCompression(makeFile('a.webp', 'image/webp', 500 * 1024))).toBe(true);
  });

  it('skips non-raster-photo types regardless of size', () => {
    expect(shouldAttemptCompression(makeFile('a.heic', 'image/heic', 500 * 1024))).toBe(false);
    expect(shouldAttemptCompression(makeFile('a.pdf', 'application/pdf', 500 * 1024))).toBe(false);
  });
});

describe('compressImageFile', () => {
  it('returns the original file unchanged when it is already small', async () => {
    const file = makeFile('small.jpg', 'image/jpeg', 10 * 1024);
    expect(await compressImageFile(file)).toBe(file);
  });

  it('returns the original file unchanged for a non-compressible type', async () => {
    const file = makeFile('doc.heic', 'image/heic', 500 * 1024);
    expect(await compressImageFile(file)).toBe(file);
  });

  // jsdom has no real image decoder (no `canvas` native package installed —
  // see package.json), so Image.onload never fires here and
  // Image.onerror often doesn't either, for a large "image" that isn't
  // actually valid image bytes. compressImageFile's internal load timeout
  // (see imageCompression.ts) is what guarantees this still resolves
  // instead of hanging forever — this test fast-forwards past that
  // timeout with fake timers rather than waiting on it in real time.
  it('falls back to the original file when the environment cannot decode the image', async () => {
    vi.useFakeTimers();
    try {
      const file = makeFile('big.jpg', 'image/jpeg', 500 * 1024);
      const resultPromise = compressImageFile(file);
      await vi.advanceTimersByTimeAsync(9000);
      const result = await resultPromise;
      expect(result).toBe(file);
    } finally {
      vi.useRealTimers();
    }
  });
});
