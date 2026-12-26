import '@testing-library/jest-dom';

// jsdom doesn't implement URL.createObjectURL/revokeObjectURL. Several data
// paths (evidence/motivation-image/custom-background blob caching — see
// src/lib/dataClient/localStore.ts — and src/lib/imageCompression.ts) call
// it, so any test that exercises those paths needs at least a
// non-throwing stub. Each call returns a unique fake URL; tests never
// dereference it as a real image (jsdom has no image decoder either way —
// see tests/imageCompression.test.ts for how that's handled).
let objectUrlCounter = 0;
if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => `blob:mock-${++objectUrlCounter}`;
}
if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => undefined;
}
