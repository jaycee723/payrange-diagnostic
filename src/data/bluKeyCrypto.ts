/**
 * BluKey key-derivation and HMAC layer.
 *
 * Runs identically in the browser (Web Crypto) and Node 18+ (globalThis.crypto),
 * so the same code path serves the UI composer and the Node tests.
 */

/** Protocol reference constant used for frame key derivation (public SDK reference). */
export const PROTOCOL_SEED = '25c89e2fc40c2ea4215ae66c821ed11f';

const SEED_DERIVATION_MASK = 0x3c;

/** Internal key-domain labels resolved from the seed material. */
export const KEY_DOMAINS = {
  device: 'dRahasyam',
  session: 'sRahasyam',
  payment: 'pRahasyam',
} as const;

export type KeyDomain = keyof typeof KEY_DOMAINS;

export interface DerivedKeySet {
  deviceKey: Uint8Array;
  sessionKey: Uint8Array;
  paymentKey: Uint8Array;
  deviceKeyHex: string;
  sessionKeyHex: string;
  paymentKeyHex: string;
}

// ---------------------------------------------------------------------------
// Byte helpers
// ---------------------------------------------------------------------------

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out.toUpperCase();
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/[\s:-]/g, '');
  if (clean.length % 2 !== 0) throw new Error('Hex string must have an even length');
  if (!/^[0-9A-Fa-f]*$/.test(clean)) throw new Error('Hex string contains non-hex characters');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function asciiBytes(value: string): Uint8Array {
  const out = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i += 1) out[i] = value.charCodeAt(i) & 0xff;
  return out;
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** SHA-256 implementation for synchronous browser/Node frame composition. */
export function sha256Sync(data: Uint8Array): Uint8Array {
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bitLength = data.length * 8;
  const paddedLength = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);
  const w = new Uint32Array(64);
  const rotate = (v: number, n: number) => (v >>> n) | (v << (32 - n));
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotate(w[i - 15], 7) ^ rotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotate(w[i - 2], 17) ^ rotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + k[i] + w[i]) >>> 0;
      const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  const result = new Uint8Array(32);
  h.forEach((value, i) => {
    result[i * 4] = value >>> 24;
    result[i * 4 + 1] = value >>> 16;
    result[i * 4 + 2] = value >>> 8;
    result[i * 4 + 3] = value;
  });
  return result;
}

export function hmacSha256Sync(key: Uint8Array, data: Uint8Array): Uint8Array {
  let normalized = key;
  if (key.length > 64) normalized = sha256Sync(key);
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  ipad.set(normalized);
  opad.set(normalized);
  for (let i = 0; i < 64; i += 1) {
    ipad[i] ^= 0x36;
    opad[i] ^= 0x5c;
  }
  const inner = new Uint8Array(64 + data.length);
  inner.set(ipad);
  inner.set(data, 64);
  const outer = new Uint8Array(64 + 32);
  outer.set(opad);
  outer.set(sha256Sync(inner), 64);
  return sha256Sync(outer);
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Key derivation
// ---------------------------------------------------------------------------

/**
 * Derive a 32-byte domain key.
 * material = seed(16B) || domainLabel(ASCII) || deviceId(ASCII)
 * key[i]   = material[i % material.length] ^ 0x3C
 */
export function deriveDomainKey(deviceId: string, domain: KeyDomain): Uint8Array {
  const seed = fromHex(PROTOCOL_SEED);
  const material = concatBytes(seed, asciiBytes(KEY_DOMAINS[domain]), asciiBytes(deviceId));
  const key = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    key[i] = material[i % material.length] ^ SEED_DERIVATION_MASK;
  }
  return key;
}

/** Derive the full three-key set for a device. */
export function deriveKeySet(deviceId: string): DerivedKeySet {
  const deviceKey = deriveDomainKey(deviceId, 'device');
  const sessionKey = deriveDomainKey(deviceId, 'session');
  const paymentKey = deriveDomainKey(deviceId, 'payment');
  return {
    deviceKey,
    sessionKey,
    paymentKey,
    deviceKeyHex: toHex(deviceKey),
    sessionKeyHex: toHex(sessionKey),
    paymentKeyHex: toHex(paymentKey),
  };
}

export function deriveFrameKey(deviceId: string): Uint8Array {
  return deriveKeySet(deviceId).deviceKey;
}

// ---------------------------------------------------------------------------
// HMAC-SHA256
// ---------------------------------------------------------------------------

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new Error('Web Crypto (crypto.subtle) is unavailable in this environment');
  }
  return c.subtle;
}

/** HMAC-SHA256 over `data` with `key`; returns the full 32-byte digest. */
export async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await subtle().importKey(
    'raw',
    key as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await subtle().sign('HMAC', cryptoKey, data as unknown as BufferSource);
  return new Uint8Array(sig);
}

/** HMAC-SHA256 truncated to `length` bytes (default 16). */
export async function hmacSha256Truncated(
  key: Uint8Array,
  data: Uint8Array,
  length = 16
): Promise<Uint8Array> {
  const full = await hmacSha256(key, data);
  return full.subarray(0, Math.min(length, full.length));
}