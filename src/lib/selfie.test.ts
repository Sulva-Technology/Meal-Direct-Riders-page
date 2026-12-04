import assert from 'node:assert/strict';
import { cameraErrorMessage, squareCrop } from './selfie';

// Landscape frame: crop a centered square.
assert.deepEqual(squareCrop(1280, 720), { sx: 280, sy: 0, size: 720 });
// Portrait frame (typical phone front camera).
assert.deepEqual(squareCrop(720, 1280), { sx: 0, sy: 280, size: 720 });
// Already square.
assert.deepEqual(squareCrop(640, 640), { sx: 0, sy: 0, size: 640 });

// DOMException is available in Node 17+.
assert.match(cameraErrorMessage(new DOMException('x', 'NotAllowedError')), /blocked/i);
assert.match(cameraErrorMessage(new DOMException('x', 'NotFoundError')), /No front camera/);
assert.match(cameraErrorMessage(new DOMException('x', 'NotReadableError')), /another app/);
assert.match(cameraErrorMessage(new Error('boom')), /Could not start your camera/);

console.log('selfie tests passed');
