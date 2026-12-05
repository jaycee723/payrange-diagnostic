/**
 * PayRange 168-Byte (BF03260C) Binary Session Frame Parser,
 * Pre-Flight Replay / Fingerprint Validator & Outbound Proxy URL Guard.
 *
 * Strictly read-only inspection and validation — never extracts keys or signs tokens locally.
 * Live 168-byte frames must be issued by an authorized PayRange Operator API backend.
 */

export const PAYRANGE_TOKEN_BYTE_LENGTH = 168;
export const PAYRANGE_TOKEN_HEX_LENGTH = 336;
export const PAYRANGE_TOKEN_DELIMITER_HEX = 'A5A5A5A5';
export const PAYRANGE_TOKEN_GEN2_BALANCE_FLAG = '01';
export const PAYRANGE_TOKEN_GEN1_BALANCE_FLAG = '00';

export type TokenInputFormat = 'hex' | 'base64' | 'unknown';
export type TokenHardwareGeneration = 'gen2' | 'gen1';
export type TokenReplayWindowHours = 24 | 48;
export type TokenCheckStatus = 'pass' | 'warn' | 'violation';

export interface TokenValidationCheck {
  id:
    | 'token_length'
    | 'token_delimiter'
    | 'token_balance_flag'
    | 'token_timestamp_replay'
    | 'token_crypto_blob'
    | 'token_fingerprint_match';
  title: string;
  status: TokenCheckStatus;
  observed: string;
  requirement: string;
  remediation: string;
}

export interface TokenByteSegment {
  id: string;
  byteRange: string;
  byteLength: number;
  label: string;
  hexValue: string;
  decodedSummary: string;
  status: TokenCheckStatus;
}

export interface Token168ValidationOptions {
  maxAgeHours?: TokenReplayWindowHours;
  hardwareGeneration?: TokenHardwareGeneration;
  expectedFingerprintHex?: string | null;
  now?: Date;
}

export interface ParsedToken168Result {
  inputFormat: TokenInputFormat;
  normalizedHex: string;
  byteLength: number;
  isExact168Bytes: boolean;
  headerHex: string;
  accountIdBcd: string;
  balanceFlagHex: string;
  timestampHex: string;
  parsedTimestampIso: string | null;
  timestampAgeHours: number | null;
  delimiterHex: string;
  hasValidDelimiter: boolean;
  machineKeyHex: string;
  cryptoBlobHex: string;
  cryptoBlobByteLength: number;
  machineFingerprintHex: string;
  segments: TokenByteSegment[];
  checks: TokenValidationCheck[];
  violationCount: number;
  warningCount: number;
  passCount: number;
  overallStatus: 'clear' | 'warning' | 'violation';
  safeToDispatch: boolean;
  parseError?: string;
}

export interface Token168TelemetrySummary {
  byteLength: number;
  isExact168Bytes: boolean;
  hasValidDelimiter: boolean;
  balanceFlagHex: string;
  hardwareGeneration: TokenHardwareGeneration;
  parsedTimestampIso: string | null;
  timestampAgeHours: number | null;
  maxAgeHours: TokenReplayWindowHours;
  fingerprintMatched: boolean | null;
  hasNonZeroCryptoBlob: boolean;
  overallStatus: 'clear' | 'warning' | 'violation';
  violationCount: number;
  warningCount: number;
}

function decodeBase64ToBytes(b64: string): Uint8Array | null {
  try {
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      const buf = Buffer.from(b64, 'base64');
      // Verify round-trip canonical shape (ignoring padding differences)
      if (buf.length === 0) return null;
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
    return null;
  } catch {
    return null;
  }
}

export function bytesToHexUpper(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).toUpperCase().padStart(2, '0');
  }
  return hex;
}

/**
 * Normalizes a user-pasted or API-returned Hex or Base64 token string into uppercase Hex.
 */
export function normalizeTokenInputToHex(rawInput: string): {
  inputFormat: TokenInputFormat;
  hex: string;
  error?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { inputFormat: 'unknown', hex: '', error: 'Empty token input.' };
  }

  // Strip optional 0x prefixes and common separators for hex detection
  const strippedHex = trimmed.replace(/0x/gi, '').replace(/[\s:-]+/g, '');
  if (/^[0-9a-fA-F]+$/.test(strippedHex)) {
    if (strippedHex.length % 2 !== 0) {
      return {
        inputFormat: 'hex',
        hex: strippedHex.toUpperCase(),
        error: 'Hex string must contain an even number of hexadecimal characters.',
      };
    }
    return {
      inputFormat: 'hex',
      hex: strippedHex.toUpperCase(),
    };
  }

  // Try Base64 decoding (standard or URL-safe Base64)
  const compact = trimmed.replace(/\s+/g, '');
  const normalizedB64 = compact.replace(/-/g, '+').replace(/_/g, '/');
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(normalizedB64) && normalizedB64.length >= 4) {
    const padded =
      normalizedB64.length % 4 === 0
        ? normalizedB64
        : normalizedB64 + '='.repeat(4 - (normalizedB64.length % 4));
    const decoded = decodeBase64ToBytes(padded);
    if (decoded && decoded.length > 0) {
      return {
        inputFormat: 'base64',
        hex: bytesToHexUpper(decoded),
      };
    }
  }

  return {
    inputFormat: 'unknown',
    hex: '',
    error: 'Unrecognized token encoding. Paste a 336-character Hex string or Base64 session token.',
  };
}

function decodeBcdAccountId(header7BytesHex: string): { validBcd: boolean; formatted: string } {
  if (!header7BytesHex) return { validBcd: false, formatted: '--' };
  const validBcd = /^[0-9]+$/.test(header7BytesHex);
  if (validBcd) {
    const trimmedLeading = header7BytesHex.replace(/^0+/, '') || '0';
    return { validBcd: true, formatted: trimmedLeading };
  }
  return { validBcd: false, formatted: `0x${header7BytesHex}` };
}

function isValidCalendarParts(
  yearFull: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): boolean {
  if (yearFull < 2015 || yearFull > 2099) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (hour < 0 || hour > 23) return false;
  if (minute < 0 || minute > 59) return false;
  if (second < 0 || second > 59) return false;
  const check = new Date(Date.UTC(yearFull, month - 1, day, hour, minute, second));
  return (
    check.getUTCFullYear() === yearFull &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Decodes bytes 10–15 (6 bytes: YY MM DD HH MM SS).
 * Supports BCD-encoded decimal pairs (e.g. 26 12 05 14 30 00) and falls back to binary octets
 * if non-decimal hex nibbles are present.
 */
export function parsePayRangeTimestampHex(timestamp12Hex: string): {
  valid: boolean;
  iso: string | null;
  encoding: 'bcd' | 'binary' | 'invalid';
} {
  if (timestamp12Hex.length !== 12 || !/^[0-9A-F]{12}$/.test(timestamp12Hex)) {
    return { valid: false, iso: null, encoding: 'invalid' };
  }

  const pairs = [
    timestamp12Hex.slice(0, 2),
    timestamp12Hex.slice(2, 4),
    timestamp12Hex.slice(4, 6),
    timestamp12Hex.slice(6, 8),
    timestamp12Hex.slice(8, 10),
    timestamp12Hex.slice(10, 12),
  ];

  // Try BCD decimal first
  if (pairs.every((p) => /^[0-9]{2}$/.test(p))) {
    const [yy, mm, dd, hh, min, ss] = pairs.map((p) => parseInt(p, 10));
    const yearFull = 2000 + yy;
    if (isValidCalendarParts(yearFull, mm, dd, hh, min, ss)) {
      return {
        valid: true,
        iso: new Date(Date.UTC(yearFull, mm - 1, dd, hh, min, ss)).toISOString(),
        encoding: 'bcd',
      };
    }
  }

  // Fallback to raw unsigned binary octets
  const [yyB, mmB, ddB, hhB, minB, ssB] = pairs.map((p) => parseInt(p, 16));
  const yearFullB = 2000 + yyB;
  if (isValidCalendarParts(yearFullB, mmB, ddB, hhB, minB, ssB)) {
    return {
      valid: true,
      iso: new Date(Date.UTC(yearFullB, mmB - 1, ddB, hhB, minB, ssB)).toISOString(),
      encoding: 'binary',
    };
  }

  return { valid: false, iso: null, encoding: 'invalid' };
}

function sliceByteHex(hex: string, startByte: number, endByteInclusive: number): string {
  const startChar = startByte * 2;
  const endChar = (endByteInclusive + 1) * 2;
  if (startChar >= hex.length) return '';
  return hex.slice(startChar, Math.min(hex.length, endChar));
}

function normalizeFingerprintHex(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
}

/**
 * Parses and validates a 168-byte PayRange BF03260C session token (Hex or Base64)
 * across all structural byte offsets and pre-flight replay/fingerprint/generation rules.
 */
export function parseAndValidateToken168(
  rawInput: string,
  options: Token168ValidationOptions = {}
): ParsedToken168Result {
  const maxAgeHours: TokenReplayWindowHours = options.maxAgeHours ?? 24;
  const hardwareGeneration: TokenHardwareGeneration = options.hardwareGeneration ?? 'gen2';
  const expectedFp = normalizeFingerprintHex(options.expectedFingerprintHex);
  const now = options.now ?? new Date();

  const normalized = normalizeTokenInputToHex(rawInput);
  const hex = normalized.hex;
  const byteLength = Math.floor(hex.length / 2);
  const isExact168Bytes = !normalized.error && hex.length === PAYRANGE_TOKEN_HEX_LENGTH;

  const headerHex = sliceByteHex(hex, 0, 7);
  const accountBcd = decodeBcdAccountId(sliceByteHex(hex, 0, 6));
  const balanceFlagHex = sliceByteHex(hex, 7, 7);
  const timestampHex = sliceByteHex(hex, 10, 15);
  const delimiterHex = sliceByteHex(hex, 28, 31);
  const machineKeyHex = sliceByteHex(hex, 32, 39);
  const cryptoBlobHex = sliceByteHex(hex, 40, 159);
  const cryptoBlobByteLength = Math.floor(cryptoBlobHex.length / 2);
  const machineFingerprintHex = sliceByteHex(hex, 160, 167);

  const hasValidDelimiter = delimiterHex === PAYRANGE_TOKEN_DELIMITER_HEX;
  const tsParsed = parsePayRangeTimestampHex(timestampHex);
  const parsedTimestampIso = tsParsed.iso;
  const timestampAgeHours = parsedTimestampIso
    ? Math.round(((now.getTime() - Date.parse(parsedTimestampIso)) / (1000 * 60 * 60)) * 100) / 100
    : null;

  const checks: TokenValidationCheck[] = [];

  // 1. Exact 168-Byte Length
  checks.push({
    id: 'token_length',
    title: 'Exact 168-Byte Frame Size',
    status: isExact168Bytes ? 'pass' : 'violation',
    observed: normalized.error
      ? normalized.error
      : `${byteLength} bytes (${hex.length} hex chars · ${normalized.inputFormat.toUpperCase()})`,
    requirement: 'BF03260C session frame must be exactly 168 bytes (336 hexadecimal characters).',
    remediation: isExact168Bytes
      ? 'Exact 168-byte binary structure verified.'
      : 'Fetch a complete 168-byte session token from the Operator API or verify no characters were truncated during copy.',
  });

  // 2. Structural Delimiter (Bytes 28–31: A5A5A5A5)
  checks.push({
    id: 'token_delimiter',
    title: 'Structural Delimiter (Bytes 28–31)',
    status: hasValidDelimiter ? 'pass' : 'violation',
    observed: delimiterHex ? `0x${delimiterHex}` : 'Missing (frame too short)',
    requirement: `Bytes 28–31 must contain structural marker 0x${PAYRANGE_TOKEN_DELIMITER_HEX}.`,
    remediation: hasValidDelimiter
      ? 'A5A5A5A5 structural boundary confirmed.'
      : 'Do not transmit malformed frames. Verify the token came from an authorized PayRange session endpoint.',
  });

  // 3. Balance Flag Compatibility (Byte 7: Gen2 0x01 vs Gen1 0x00)
  let balanceStatus: TokenCheckStatus;
  let balanceObserved: string;
  let balanceRemediation: string;
  if (balanceFlagHex === PAYRANGE_TOKEN_GEN2_BALANCE_FLAG) {
    balanceStatus = 'pass';
    balanceObserved = '0x01 (Funded — Gen1 & Gen2 compatible)';
    balanceRemediation = 'Funded balance flag verified for both Gen2 and Gen1 BluKey hardware.';
  } else if (balanceFlagHex === PAYRANGE_TOKEN_GEN1_BALANCE_FLAG) {
    if (hardwareGeneration === 'gen2') {
      balanceStatus = 'violation';
      balanceObserved = '0x00 (Unfunded / Legacy Gen1 flag)';
      balanceRemediation =
        'Gen2 BluKey firmware requires Byte 7 = 0x01 (funded). Request a funded session token or switch policy to Gen1 only if targeting legacy hardware.';
    } else {
      balanceStatus = 'warn';
      balanceObserved = '0x00 (Gen1 legacy mode accepted)';
      balanceRemediation =
        'Accepted under Gen1 compatibility policy, but Gen2 BluKey units will reject Byte 7 = 0x00.';
    }
  } else {
    balanceStatus = 'violation';
    balanceObserved = balanceFlagHex ? `0x${balanceFlagHex} (Unexpected flag)` : 'Missing byte 7';
    balanceRemediation = 'Byte 7 must be 0x01 (Gen2 funded) or 0x00 (Gen1 legacy).';
  }
  checks.push({
    id: 'token_balance_flag',
    title: 'Balance Flag Compatibility (Byte 7)',
    status: balanceStatus,
    observed: balanceObserved,
    requirement:
      hardwareGeneration === 'gen2'
        ? 'Gen2 Strict: Byte 7 must equal 0x01 (funded).'
        : 'Gen1 Compatible: Byte 7 = 0x01 preferred; 0x00 allowed with advisory.',
    remediation: balanceRemediation,
  });

  // 4. Timestamp Freshness & Replay Prevention (Bytes 10–15: YY MM DD HH MM SS)
  let tsStatus: TokenCheckStatus;
  let tsObserved: string;
  let tsRemediation: string;
  if (!tsParsed.valid || timestampAgeHours === null || !parsedTimestampIso) {
    tsStatus = 'violation';
    tsObserved = timestampHex ? `0x${timestampHex} (Unparseable YYMMDDHHMMSS)` : 'Missing bytes 10–15';
    tsRemediation = 'Hold dispatch. Request a freshly timestamped token from the Operator API.';
  } else if (timestampAgeHours < -0.25) {
    tsStatus = 'warn';
    tsObserved = `${parsedTimestampIso} (${Math.abs(timestampAgeHours).toFixed(1)}h ahead of local clock)`;
    tsRemediation = 'Verify system UTC clock synchronization before writing to BluKey.';
  } else if (timestampAgeHours > maxAgeHours) {
    tsStatus = 'violation';
    tsObserved = `${parsedTimestampIso} (Age ${timestampAgeHours.toFixed(1)}h > ${maxAgeHours}h limit)`;
    tsRemediation = `Replay risk: token exceeds the ${maxAgeHours}-hour freshness policy. Fetch a fresh session token before BLE write.`;
  } else if (timestampAgeHours > maxAgeHours * 0.75) {
    tsStatus = 'warn';
    tsObserved = `${parsedTimestampIso} (Age ${timestampAgeHours.toFixed(1)}h — nearing ${maxAgeHours}h threshold)`;
    tsRemediation = 'Token is valid now but nearing timeout; refresh soon for uninterrupted dispatch.';
  } else {
    tsStatus = 'pass';
    tsObserved = `${parsedTimestampIso} (Age ${Math.max(0, timestampAgeHours).toFixed(2)}h · ${tsParsed.encoding.toUpperCase()})`;
    tsRemediation = `Within ${maxAgeHours}-hour replay protection window.`;
  }
  checks.push({
    id: 'token_timestamp_replay',
    title: `Timestamp Replay Window (${maxAgeHours}h · Bytes 10–15)`,
    status: tsStatus,
    observed: tsObserved,
    requirement: `Timestamp (YY MM DD HH MM SS) must be valid and no older than ${maxAgeHours} hours.`,
    remediation: tsRemediation,
  });

  // 5. 120-Byte Signed Cryptographic Payload (Bytes 40–159)
  const cryptoIsAllZero = cryptoBlobHex.length > 0 && /^0+$/.test(cryptoBlobHex);
  const cryptoValid = cryptoBlobByteLength === 120 && !cryptoIsAllZero;
  checks.push({
    id: 'token_crypto_blob',
    title: 'Signed Cryptographic Payload (Bytes 40–159)',
    status: cryptoValid ? 'pass' : 'violation',
    observed:
      cryptoBlobByteLength !== 120
        ? `${cryptoBlobByteLength} / 120 bytes present`
        : cryptoIsAllZero
          ? '120 bytes (All zeros — Unsigned structural sample)'
          : `120 bytes signed payload (${cryptoBlobHex.slice(0, 12)}…${cryptoBlobHex.slice(-8)})`,
    requirement: 'Bytes 40–159 must contain a 120-byte server-signed HMAC-SHA256 payload.',
    remediation: cryptoValid
      ? 'Server-signed 120-byte crypto block present.'
      : 'Unsigned or incomplete crypto payload detected. Fetch an authorized pre-signed token via POST /api/payrange/sessions before BLE dispatch.',
  });

  // 6. Hardware Machine Fingerprint Match (Bytes 160–167)
  let fpStatus: TokenCheckStatus;
  let fpObserved: string;
  let fpRemediation: string;
  if (machineFingerprintHex.length !== 16) {
    fpStatus = 'violation';
    fpObserved = machineFingerprintHex
      ? `Incomplete (${machineFingerprintHex.length / 2} / 8 bytes)`
      : 'Missing bytes 160–167';
    fpRemediation = 'Token must include an 8-byte Machine Fingerprint in bytes 160–167.';
  } else if (!expectedFp) {
    fpStatus = 'warn';
    fpObserved = `0x${machineFingerprintHex} (No target device fingerprint set)`;
    fpRemediation =
      'Pair a BluKey device or enter the expected 8-byte Machine Fingerprint to confirm cross-device targeting.';
  } else if (machineFingerprintHex === expectedFp) {
    fpStatus = 'pass';
    fpObserved = `0x${machineFingerprintHex} (Matches target BluKey)`;
    fpRemediation = 'Token fingerprint matches the target BluKey device.';
  } else {
    fpStatus = 'violation';
    fpObserved = `Token 0x${machineFingerprintHex} ≠ Target 0x${expectedFp}`;
    fpRemediation =
      'Cross-device mismatch blocked. Request a session token bound to the connected BluKey device fingerprint.';
  }
  checks.push({
    id: 'token_fingerprint_match',
    title: 'Hardware Machine Fingerprint (Bytes 160–167)',
    status: fpStatus,
    observed: fpObserved,
    requirement: 'Bytes 160–167 must match the target BluKey device fingerprint before BLE write.',
    remediation: fpRemediation,
  });

  const segments: TokenByteSegment[] = [
    {
      id: 'header',
      byteRange: '0–7',
      byteLength: Math.floor(headerHex.length / 2),
      label: 'Header, Account ID (BCD) & Balance Flag',
      hexValue: headerHex || '--',
      decodedSummary: `Account ${accountBcd.formatted} · Byte 7 = ${balanceFlagHex ? `0x${balanceFlagHex}` : '--'}`,
      status: balanceStatus,
    },
    {
      id: 'timestamp',
      byteRange: '10–15',
      byteLength: Math.floor(timestampHex.length / 2),
      label: 'Timestamp (YY MM DD HH MM SS)',
      hexValue: timestampHex || '--',
      decodedSummary: parsedTimestampIso
        ? `${parsedTimestampIso.replace('T', ' ').replace('.000Z', ' UTC')} (${Math.max(0, timestampAgeHours ?? 0).toFixed(1)}h)`
        : 'Invalid or missing timestamp',
      status: tsStatus,
    },
    {
      id: 'delimiter',
      byteRange: '28–31',
      byteLength: Math.floor(delimiterHex.length / 2),
      label: 'Structural Delimiter',
      hexValue: delimiterHex || '--',
      decodedSummary: hasValidDelimiter
        ? 'Verified A5A5A5A5 boundary'
        : 'Expected A5A5A5A5',
      status: hasValidDelimiter ? 'pass' : 'violation',
    },
    {
      id: 'machine_key',
      byteRange: '32–39',
      byteLength: Math.floor(machineKeyHex.length / 2),
      label: 'Hardware Machine Key',
      hexValue: machineKeyHex || '--',
      decodedSummary:
        machineKeyHex.length === 16 ? '8-byte static device key slot' : 'Incomplete machine key',
      status: machineKeyHex.length === 16 ? 'pass' : 'violation',
    },
    {
      id: 'crypto_blob',
      byteRange: '40–159',
      byteLength: cryptoBlobByteLength,
      label: 'HMAC-SHA256 Cryptographic Payload',
      hexValue: cryptoBlobHex || '--',
      decodedSummary: cryptoValid
        ? '120-byte server-signed payload'
        : cryptoIsAllZero
          ? 'Unsigned zeroed placeholder (not dispatchable)'
          : `${cryptoBlobByteLength} / 120 bytes`,
      status: cryptoValid ? 'pass' : 'violation',
    },
    {
      id: 'fingerprint',
      byteRange: '160–167',
      byteLength: Math.floor(machineFingerprintHex.length / 2),
      label: 'Hardware Machine Fingerprint',
      hexValue: machineFingerprintHex || '--',
      decodedSummary:
        fpStatus === 'pass'
          ? 'Matches target BluKey device'
          : fpStatus === 'warn'
            ? '8-byte fingerprint (target unset)'
            : 'Fingerprint mismatch or missing',
      status: fpStatus,
    },
  ];

  const violationCount = checks.filter((c) => c.status === 'violation').length;
  const warningCount = checks.filter((c) => c.status === 'warn').length;
  const passCount = checks.filter((c) => c.status === 'pass').length;
  const overallStatus: ParsedToken168Result['overallStatus'] =
    violationCount > 0 ? 'violation' : warningCount > 0 ? 'warning' : 'clear';

  return {
    inputFormat: normalized.inputFormat,
    normalizedHex: hex,
    byteLength,
    isExact168Bytes,
    headerHex,
    accountIdBcd: accountBcd.formatted,
    balanceFlagHex,
    timestampHex,
    parsedTimestampIso,
    timestampAgeHours,
    delimiterHex,
    hasValidDelimiter,
    machineKeyHex,
    cryptoBlobHex,
    cryptoBlobByteLength,
    machineFingerprintHex,
    segments,
    checks,
    violationCount,
    warningCount,
    passCount,
    overallStatus,
    safeToDispatch: violationCount === 0,
    parseError: normalized.error,
  };
}

/**
 * Extracts a non-sensitive structural telemetry summary suitable for optional Gemini analytics.
 * Never includes raw crypto bytes or secret credentials.
 */
export function buildToken168TelemetrySummary(
  parsed: ParsedToken168Result,
  options: {
    maxAgeHours: TokenReplayWindowHours;
    hardwareGeneration: TokenHardwareGeneration;
  }
): Token168TelemetrySummary {
  const fpCheck = parsed.checks.find((c) => c.id === 'token_fingerprint_match');
  const cryptoCheck = parsed.checks.find((c) => c.id === 'token_crypto_blob');
  return {
    byteLength: parsed.byteLength,
    isExact168Bytes: parsed.isExact168Bytes,
    hasValidDelimiter: parsed.hasValidDelimiter,
    balanceFlagHex: parsed.balanceFlagHex || 'NONE',
    hardwareGeneration: options.hardwareGeneration,
    parsedTimestampIso: parsed.parsedTimestampIso,
    timestampAgeHours: parsed.timestampAgeHours,
    maxAgeHours: options.maxAgeHours,
    fingerprintMatched:
      fpCheck?.status === 'pass' ? true : fpCheck?.status === 'violation' ? false : null,
    hasNonZeroCryptoBlob: cryptoCheck?.status === 'pass',
    overallStatus: parsed.overallStatus,
    violationCount: parsed.violationCount,
    warningCount: parsed.warningCount,
  };
}

/**
 * Generates a clearly unsigned (all-zero 120-byte crypto payload) 168-byte structural sample frame
 * purely for testing offset slicing, timestamp math, balance flag policy, and fingerprint matching.
 * Cannot be used to activate hardware (pre-flight gate automatically blocks zeroed crypto payloads).
 */
export function buildStructuralSampleToken168Hex(options?: {
  fingerprintHex?: string;
  balanceFlag?: '01' | '00';
  now?: Date;
}): string {
  const now = options?.now ?? new Date();
  const fp = normalizeFingerprintHex(options?.fingerprintHex)
    .padEnd(16, '0')
    .slice(0, 16);
  const balanceFlag = options?.balanceFlag === '00' ? '00' : '01';

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const yy = pad2(now.getUTCFullYear() % 100);
  const mm = pad2(now.getUTCMonth() + 1);
  const dd = pad2(now.getUTCDate());
  const hh = pad2(now.getUTCHours());
  const min = pad2(now.getUTCMinutes());
  const ss = pad2(now.getUTCSeconds());

  const bytes0To7 = `00001048293501${balanceFlag}`; // 7-byte BCD account + byte 7 balance flag
  const bytes8To9 = '0000';
  const bytes10To15 = `${yy}${mm}${dd}${hh}${min}${ss}`;
  const bytes16To27 = '00'.repeat(12);
  const bytes28To31 = PAYRANGE_TOKEN_DELIMITER_HEX;
  const bytes32To39 = '1122334455667788'; // sample 8-byte structural machine key placeholder
  const bytes40To159 = '00'.repeat(120); // strictly unsigned zeroed slot
  const bytes160To167 = fp || '483B00FEFFE8797C';

  return (
    bytes0To7 +
    bytes8To9 +
    bytes10To15 +
    bytes16To27 +
    bytes28To31 +
    bytes32To39 +
    bytes40To159 +
    bytes160To167
  ).toUpperCase();
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((o) => o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  }

  // IPv6 ULA / link-local / mapped loopback
  if (
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80') ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('::ffff:10.') ||
    lower.startsWith('::ffff:169.254.') ||
    lower.startsWith('::ffff:192.168.')
  ) {
    return true;
  }

  return false;
}

/**
 * Validates a custom external HTTPS Operator backend URL before server-side proxy dispatch.
 * Enforces HTTPS-only transport and blocks loopback, private-network, and metadata addresses.
 */
export function validateCustomOperatorBackendUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Custom external Operator backend URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'Invalid URL format. Provide a full HTTPS URL (e.g., https://api.payrange.com/operator/v1/sessions).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'External Operator backend URL must use HTTPS (TLSv1.3). Plain HTTP is blocked.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'Embedded URL credentials are not permitted. Configure credentials server-side.',
    };
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return {
      valid: false,
      error: 'Loopback, private-network, and internal metadata hosts are blocked for proxy requests.',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}
