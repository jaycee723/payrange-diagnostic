import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  composeSessionFrame,
  composeSessionFrameBase64,
  computeFrameDigest,
  deriveFrameKey,
  parseTransactionConfirmation,
  FRAME_DELIMITER,
  FRAME_TOTAL_BYTES,
  PROTOCOL_SEED,
} from './sessionFrameComposer';

const fixedOptions = {
  deviceId: 'TESTDEV1',
  machineFingerprint: '4AE75705B9F9420E',
  amountCents: 250,
  machineKey: Buffer.alloc(8, 0x11),
  sessionId: Buffer.alloc(8, 0xab),
  issuedAt: new Date('2025-01-15T10:30:00Z'),
  validityHours: 24,
};

test('frame key derivation is deterministic, 32 bytes, device-specific', () => {
  const keyA = deriveFrameKey('TESTDEV1');
  const keyB = deriveFrameKey('TESTDEV1');
  const keyC = deriveFrameKey('OTHERDEV');
  assert.equal(keyA.length, 32);
  assert.deepEqual(keyA, keyB);
  assert.notDeepEqual(keyA, keyC);
});

test('composed frame is 336 hex chars (168 bytes) uppercase', () => {
  const hex = composeSessionFrame(fixedOptions);
  assert.equal(hex.length, FRAME_TOTAL_BYTES * 2);
  assert.match(hex, /^[0-9A-F]+$/);
});

test('structural fields land at documented offsets', () => {
  const bytes = Buffer.from(composeSessionFrame(fixedOptions), 'hex');
  // Delimiter at 28–31
  assert.equal(bytes.subarray(28, 32).toString('hex'), Buffer.from(FRAME_DELIMITER).toString('hex'));
  // Timestamp 2025-01-15 10:30:00 UTC at 10–15
  assert.deepEqual(bytes.subarray(10, 16), Buffer.from([0x25, 0x01, 0x15, 0x10, 0x30, 0x00]));
  // Amount 250 cents BCD at 48–51
  assert.deepEqual(bytes.subarray(48, 52), Buffer.from([0x00, 0x00, 0x02, 0x50]));
  // Expiry +24h at 52–57: 25 01 16 10 30
  assert.deepEqual(bytes.subarray(52, 57), Buffer.from([0x25, 0x01, 0x16, 0x10, 0x30]));
  // Machine key at 32–39
  assert.deepEqual(bytes.subarray(32, 40), fixedOptions.machineKey);
  // Session id at 40–47
  assert.deepEqual(bytes.subarray(40, 48), fixedOptions.sessionId);
  // Fingerprint at 160–167
  assert.equal(bytes.subarray(160, 168).toString('hex').toUpperCase(), fixedOptions.machineFingerprint);
});

test('composition is deterministic for identical inputs', () => {
  const a = composeSessionFrame(fixedOptions);
  const b = composeSessionFrame(fixedOptions);
  assert.equal(a, b);
});

test('digest changes when amount changes', () => {
  const a = composeSessionFrame(fixedOptions);
  const b = composeSessionFrame({ ...fixedOptions, amountCents: 500 });
  assert.notEqual(a, b);
  // Bytes outside the varying/digest region (e.g., fingerprint) stay stable
  assert.equal(a.slice(320, 336), b.slice(320, 336));
});

test('computeFrameDigest matches the digest embedded in a composed frame', () => {
  const bytes = Buffer.from(composeSessionFrame(fixedOptions), 'hex');
  const expected = computeFrameDigest(bytes.subarray(0, 152), fixedOptions.deviceId);
  assert.equal(bytes.subarray(152, 160).toString('hex'), Buffer.from(expected).toString('hex'));
});

test('base64 form round-trips to the same 168-byte frame', () => {
  const hex = composeSessionFrame(fixedOptions);
  const b64 = composeSessionFrameBase64(fixedOptions);
  assert.equal(Buffer.from(b64, 'base64').toString('hex').toUpperCase(), hex);
});

test('invalid fingerprint length is rejected', () => {
  assert.throws(() => composeSessionFrame({ ...fixedOptions, machineFingerprint: '4AE757' }), /16 hex chars/);
});

test('transaction confirmation parser handles success, pending, and failure', () => {
  assert.deepEqual(parseTransactionConfirmation(Buffer.from([0x01, 0x00])), { success: true, pending: false, errorCode: 0x00 });
  assert.deepEqual(parseTransactionConfirmation(Buffer.from([0xff, 0x00])), { success: false, pending: true, errorCode: 0x00 });
  assert.deepEqual(parseTransactionConfirmation(Buffer.from([0x00, 0x07])), { success: false, pending: false, errorCode: 0x07 });
  assert.deepEqual(parseTransactionConfirmation(Buffer.alloc(0)), { success: false, pending: false, errorCode: 0xff });
});

test('protocol seed constant is intact', () => {
  assert.equal(PROTOCOL_SEED, '25c89e2fc40c2ea4215ae66c821ed11f');
});
