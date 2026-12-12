```typescript
/**
 * BluKey key-derivation and HMAC layer.
 *
 * Runs identically in the browser (Web Crypto) and Node 18+ (globalThis.crypto),
 * so the same code path serves the UI composer and the Node tests.
 */

/** Protocol reference constant used for frame key derivation (public SDK reference). */
export const PROTOCOL_SEED = '25c89e2fc40c2ea4215ae66c821f9420e';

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
```

---