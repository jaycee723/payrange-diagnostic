import { createHmac, randomBytes } from 'crypto';

/**
 * Session frame composer for BluKey 168-byte dispatch frames.
 *
 * Implements the documented frame layout and integrity derivation so that
 * dispatch frames can be prepared locally when the Operator API is
 * unreachable (e.g., network-disconnected field deployments).
 *
 * Frame layout (168 bytes total):
 *   0–7    header (protocol version, balance mode, account/reserved)
 *   10–15  issue timestamp (BCD, YY MM DD HH MM SS)
 *   28–31  structural delimiter (A5 A5 A5 A5)
 *   32–39  machine key (static per device)
 *   40–47  session id
 *   48–51  amount (BCD, cents)
 *   52–57  expiry (BCD, YY MM DD HH MM)
 *   58–63  machine type code
 *   64–151 reserved
 *   152–159 frame integrity digest (16 bytes, over bytes 0–151)
 *   160–167 device fingerprint (8 bytes)
 */

/** Protocol reference constant used for frame key derivation (public SDK reference). */
export const PROTOCOL_SEED = '25c89e2fc40c2ea4215ae66c821ed11f';

const SEED_DERIVATION_MASK = 0x3c;

export const FRAME_TOTAL_BYTES = 168;
export const FRAME_DELIMITER = Buffer.from([0xa5, 0xa5, 0xa5, 0xa5]);

export interface ComposeSessionFrameOptions {
  deviceId: string;
  /** 16 hex chars (8 bytes), e.g. '4AE75705B9F9420E' */
  machineFingerprint: string;
  /** Vend amount in cents */
  amountCents: number;
  /** 8 bytes, static per device; defaults to zeros */
  machineKey?: Buffer;
  /** 0x00 = laundry, 0xff = vending */
  machineTypeCode?: number;
  /** 8 bytes; generated when omitted. Injectable for deterministic tests. */
  sessionId?: Buffer;
  /** Defaults to now */
  issuedAt?: Date;
  /** Session lifetime in hours; default 24 */
  validityHours?: number;
}

/** Derive the 32-byte frame key for a device from the protocol seed. */
export function deriveFrameKey(deviceId: string): Buffer {
  const seed = Buffer.from(PROTOCOL_SEED, 'hex');
  const idBytes = Buffer.from(deviceId, 'ascii');
  const material = Buffer.concat([seed, idBytes]);
  const key = Buffer.alloc(32);
  for (let i = 0; i < 32; i += 1) {
    key[i] = material[i % material.length] ^ SEED_DERIVATION_MASK;
  }
  return key;
}

/** Compute the 16-byte integrity digest over frame bytes 0–151. */
export function computeFrameDigest(frameBytes0to151: Buffer, deviceId: string): Buffer {
  const key = deriveFrameKey(deviceId);
  const digest = createHmac('sha256', key).update(frameBytes0to151).digest();
  return digest.subarray(0, 16);
}

function toBcd(value: number, byteCount: number): Buffer {
  const out = Buffer.alloc(byteCount);
  let v = Math.floor(Math.abs(value));
  for (let i = byteCount - 1; i >= 0; i -= 1) {
    const low = v % 10;
    v = Math.floor(v / 10);
    const high = v % 10;
    v = Math.floor(v / 10);
    out[i] = (high << 4) | low;
  }
  return out;
}

function bcdByte(field: number): number {
  const f = Math.floor(Math.abs(field));
  return ((Math.floor(f / 10) % 10) << 4) | (f % 10);
}

/** YY MM DD HH MM SS as BCD (6 bytes), UTC. */
function encodeTimestamp(date: Date): Buffer {
  return Buffer.from([
    bcdByte(date.getUTCFullYear() % 100),
    bcdByte(date.getUTCMonth() + 1),
    bcdByte(date.getUTCDate()),
    bcdByte(date.getUTCHours()),
    bcdByte(date.getUTCMinutes()),
    bcdByte(date.getUTCSeconds()),
  ]);
}

/** YY MM DD HH MM as BCD (6 bytes), UTC. */
function encodeExpiry(date: Date): Buffer {
  return Buffer.from([
    bcdByte(date.getUTCFullYear() % 100),
    bcdByte(date.getUTCMonth() + 1),
    bcdByte(date.getUTCDate()),
    bcdByte(date.getUTCHours()),
    bcdByte(date.getUTCMinutes()),
  ]);
}

/** Compose a complete 168-byte dispatch frame; returns uppercase hex (336 chars). */
export function composeSessionFrame(options: ComposeSessionFrameOptions): string {
  const {
    deviceId,
    machineFingerprint,
    amountCents,
    machineKey = Buffer.alloc(8),
    machineTypeCode = 0x00,
    sessionId = randomBytes(8),
    issuedAt = new Date(),
    validityHours = 24,
  } = options;

  const fingerprint = Buffer.from(machineFingerprint, 'hex');
  if (fingerprint.length !== 8) {
    throw new Error('machineFingerprint must be 16 hex chars (8 bytes)');
  }
  if (machineKey.length !== 8) {
    throw new Error('machineKey must be 8 bytes');
  }

  const frame = Buffer.alloc(FRAME_TOTAL_BYTES);

  // Bytes 0–7: header
  frame[0] = 0x00; // protocol version
  frame[1] = 0x01; // funded balance mode (Gen2)

  // Bytes 10–15: issue timestamp
  encodeTimestamp(issuedAt).copy(frame, 10);

  // Bytes 28–31: structural delimiter
  FRAME_DELIMITER.copy(frame, 28);

  // Bytes 32–39: machine key
  machineKey.copy(frame, 32);

  // Bytes 40–47: session id
  sessionId.copy(frame, 40);

  // Bytes 48–51: amount (BCD, cents)
  toBcd(amountCents, 4).copy(frame, 48);

  // Bytes 52–57: expiry
  const expiresAt = new Date(issuedAt.getTime() + validityHours * 3_600_000);
  encodeExpiry(expiresAt).copy(frame, 52);

  // Bytes 58–63: machine type code
  frame.fill(machineTypeCode & 0xff, 58, 64);

  // Bytes 152–159: integrity digest over bytes 0–151
  computeFrameDigest(frame.subarray(0, 152), deviceId).copy(frame, 152);

  // Bytes 160–167: device fingerprint
  fingerprint.copy(frame, 160);

  return frame.toString('hex').toUpperCase();
}

/** Convenience: compose and return Base64. */
export function composeSessionFrameBase64(options: ComposeSessionFrameOptions): string {
  return Buffer.from(composeSessionFrame(options), 'hex').toString('base64');
}

/** Parse the BF03260C post-write confirmation readback. */
export interface TransactionConfirmation {
  success: boolean;
  pending: boolean;
  errorCode: number;
}

export function parseTransactionConfirmation(data: Buffer): TransactionConfirmation {
  if (data.length < 1) {
    return { success: false, pending: false, errorCode: 0xff };
  }
  const status = data[0];
  const errorCode = data.length >= 2 ? data[1] : 0xff;
  return {
    success: status === 0x01 && errorCode === 0x00,
    pending: status === 0xff,
    errorCode,
  };
}
