```typescript
import {
  bytesEqual,
  deriveKeySet,
  fromHex,
  hmacSha256Truncated,
  toHex,
} from './bluKeyCrypto.ts';

/**
 * Session frame composer for BluKey 168-byte dispatch frames.
 *
 * Frame layout (168 bytes):
 *   0-7     header (protocol version, balance mode, account/reserved)
 *   10-15   issue timestamp (BCD, YY MM DD HH MM SS)
 *   28-31   structural delimiter (A5 A5 A5 A5)
 *   32-39   machine key (static per device)
 *   40-47   session id
 *   48-51   amount (big-endian uint32, cents)
 *   52-57   expiry (BCD, YY MM DD HH MM)
 *   58-63   machine type code
 *   64-151  reserved
 *   152-159 frame integrity digest (16 bytes, over bytes 0-151)
 *   160-167 device fingerprint (8 bytes)
 */

export const FRAME_TOTAL_BYTES = 168;
export const FRAME_HEX_LENGTH = FRAME_TOTAL_BYTES * 2;
export const FRAME_DELIMITER = new Uint8Array([0xa5, 0xa5, 0xa5, 0xa5]);
export const DIGEST_OFFSET = 152;
export const DIGEST_LENGTH = 16;
export const FINGERPRINT_OFFSET = 160;
export const FINGERPRINT_LENGTH = 8;

export interface ComposeSessionFrameOptions {
  deviceId: string;
  /** 16 hex chars (8 bytes), e.g. '4AE75705B9F9420E' */
  machineFingerprint: string;
  /** Vend amount in cents */
  amountCents: number;
  /** 8 bytes, static per device; defaults to zeros */
  machineKey?: Uint8Array;
  /** 0x00 = laundry, 0xff = vending */
  machineTypeCode?: number;
  /** 8 bytes; random when omitted. Injectable for deterministic tests. */
  sessionId?: Uint8Array;
  /** Defaults to now */
  issuedAt?: Date;
  /** Session lifetime in hours; default 24 */
  validityHours?: number;
}

// ---------------------------------------------------------------------------
// BCD encoders
// ---------------------------------------------------------------------------

function bcdByte(field: number): number {
  const f = Math.floor(Math.abs(field));
  return ((Math.floor(f / 10) % 10) << 4) | (f % 10);
}

/** YY MM DD HH MM SS as BCD (6 bytes), UTC. */
function encodeTimestamp(date: Date): Uint8Array {
  return new Uint8Array([
    bcdByte(date.getUTCFullYear() % 100),
    bcdByte(date.getUTCMonth() + 1),
    bcdByte(date.getUTCDate()),
    bcdByte(date.getUTCHours()),
    bcdByte(date.getUTCMinutes()),
    bcdByte(date.getUTCSeconds()),
  ]);
}

/** YY MM DD HH MM as BCD (5 bytes), UTC. */
function encodeExpiry(date: Date): Uint8Array {
  return new Uint8Array([
    bcdByte(date.getUTCFullYear() % 100),
    bcdByte(date.getUTCMonth() + 1),
    bcdByte(date.getUTCDate()),
    bcdByte(date.getUTCHours()),
    bcdByte(date.getUTCMinutes()),
  ]);
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

// ---------------------------------------------------------------------------
// Digest
// ---------------------------------------------------------------------------

/** 16-byte integrity digest over frame bytes 0-151, keyed by the device key. */
export async function computeFrameDigest(
  frameBytes0to151: Uint8Array,
  deviceId: string
): Promise<Uint8Array> {
  const { deviceKey } = deriveKeySet(deviceId);
  return hmacSha256Truncated(deviceKey, frameBytes0to151, DIGEST_LENGTH);
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

/** Compose a complete 168-byte dispatch frame; returns uppercase hex (336 chars). */
export async function composeSessionFrame(
  options: ComposeSessionFrameOptions
): Promise<string> {
  const {
    deviceId,
    machineFingerprint,
    amountCents,
    machineKey = new Uint8Array(8),
    machineTypeCode = 0x00,
    sessionId = randomBytes(8),
    issuedAt = new Date(),
    validityHours = 24,
  } = options;

  const fingerprint = fromHex(machineFingerprint);
  if (fingerprint.length !== FINGERPRINT_LENGTH) {
    throw new Error('machineFingerprint must be 16 hex chars (8 bytes)');
  }
  if (machineKey.length !== 8) throw new Error('machineKey must be 8 bytes');
  if (sessionId.length !== 8) throw new Error('sessionId must be 8 bytes');
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    throw new Error('amountCents must be a finite non-negative number');
  }

  const frame = new Uint8Array(FRAME_TOTAL_BYTES);

  frame[0] = 0x00; // protocol version
  frame[1] = 0x01; // funded balance mode (Gen2)

  frame.set(encodeTimestamp(issuedAt), 10);
  frame.set(FRAME_DELIMITER, 28);
  frame.set(machineKey, 32);
  frame.set(sessionId, 40);

  const amount = Math.floor(amountCents) >>> 0;
  frame[48] = (amount >>> 24) & 0xff;
  frame[49] = (amount >>> 16) & 0xff;
  frame[50] = (amount >>> 8) & 0xff;
  frame[51] = amount & 0xff;

  frame.set(encodeExpiry(new Date(issuedAt.getTime() + validityHours * 3_600_000)), 52);
  frame.fill(machineTypeCode & 0xff, 58, 64);

  const digest = await computeFrameDigest(frame.subarray(0, DIGEST_OFFSET), deviceId);
  frame.set(digest, DIGEST_OFFSET);
  frame.set(fingerprint, FINGERPRINT_OFFSET);

  return toHex(frame);
}

/** Compose and return Base64. */
export async function composeSessionFrameBase64(
  options: ComposeSessionFrameOptions
): Promise<string> {
  const bytes = fromHex(await composeSessionFrame(options));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------

export interface FrameVerification {
  valid: boolean;
  digestMatches: boolean;
  delimiterValid: boolean;
  sizeValid: boolean;
  fingerprintHex: string | null;
  expectedDigestHex: string | null;
  actualDigestHex: string | null;
  issues: string[];
}

/**
 * Recompute the integrity digest over bytes 0-151 and compare with the digest
 * embedded at bytes 152-159. A frame that passes here was composed with the
 * correct derived device key.
 */
export async function verifySessionFrame(
  frameHex: string,
  deviceId: string
): Promise<FrameVerification> {
  const issues: string[] = [];

  if (frameHex.length !== FRAME_HEX_LENGTH) {
    return {
      valid: false,
      digestMatches: false,
      delimiterValid: false,
      sizeValid: false,
      fingerprintHex: null,
      expectedDigestHex: null,
      actualDigestHex: null,
      issues: [`Frame size mismatch: expected ${FRAME_HEX_LENGTH} hex chars, got ${frameHex.length}`],
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = fromHex(frameHex);
  } catch (err) {
    return {
      valid: false,
      digestMatches: false,
      delimiterValid: false,
      sizeValid: true,
      fingerprintHex: null,
      expectedDigestHex: null,
      actualDigestHex: null,
      issues: [err instanceof Error ? err.message : 'Invalid frame hex'],
    };
  }

  const delimiterValid = bytesEqual(bytes.subarray(28, 32), FRAME_DELIMITER);
  if (!delimiterValid) issues.push('Structural delimiter A5A5A5A5 missing at bytes 28-31');

  const expectedDigest = await computeFrameDigest(bytes.subarray(0, DIGEST_OFFSET), deviceId);
  const actualDigest = bytes.subarray(DIGEST_OFFSET, DIGEST_OFFSET + DIGEST_LENGTH);
  const digestMatches = bytesEqual(expectedDigest, actualDigest);
  if (!digestMatches) issues.push('Frame integrity digest mismatch at bytes 152-159');

  const fingerprintHex = toHex(
    bytes.subarray(FINGERPRINT_OFFSET, FINGERPRINT_OFFSET + FINGERPRINT_LENGTH)
  );

  return {
    valid: delimiterValid && digestMatches,
    digestMatches,
    delimiterValid,
    sizeValid: true,
    fingerprintHex,
    expectedDigestHex: toHex(expectedDigest),
    actualDigestHex: toHex(actualDigest),
    issues,
  };
}

// ---------------------------------------------------------------------------
// Transaction confirmation
// ---------------------------------------------------------------------------

export interface TransactionConfirmation {
  success: boolean;
  pending: boolean;
  errorCode: number;
}

/** Parse the post-write confirmation readback from the token characteristic. */
export function parseTransactionConfirmation(data: Uint8Array): TransactionConfirmation {
  if (data.length < 1) return { success: false, pending: false, errorCode: 0xff };
  const status = data[0];
  const errorCode = data.length >= 2 ? data[1] : 0xff;
  return {
    success: status === 0x01 && errorCode === 0x00,
    pending: status === 0xff,
    errorCode,
  };
}
```