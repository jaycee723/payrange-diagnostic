import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYRANGE_TOKEN_BYTE_LENGTH,
  PAYRANGE_TOKEN_DELIMITER_HEX,
  normalizeTokenInputToHex,
  parsePayRangeTimestampHex,
  parseAndValidateToken168,
  buildStructuralSampleToken168Hex,
  buildToken168TelemetrySummary,
  validateCustomOperatorBackendUrl,
} from './payrangeToken168.ts';

function buildSignedLikeToken168Hex(opts?: {
  balanceFlag?: string;
  timestampHex?: string;
  delimiterHex?: string;
  cryptoByteHex?: string;
  fingerprintHex?: string;
}): string {
  const balanceFlag = opts?.balanceFlag ?? '01';
  const ts = opts?.timestampHex ?? '261205120000'; // 2026-12-05T12:00:00Z
  const delim = opts?.delimiterHex ?? PAYRANGE_TOKEN_DELIMITER_HEX;
  const cryptoByte = opts?.cryptoByteHex ?? 'AB';
  const fp = opts?.fingerprintHex ?? '4AE75705B9F9420E';

  const bytes0To7 = `00001048293501${balanceFlag}`;
  const bytes8To9 = '0000';
  const bytes16To27 = '00'.repeat(12);
  const bytes32To39 = '1122334455667788';
  const bytes40To159 = cryptoByte.repeat(120);

  return (
    bytes0To7 +
    bytes8To9 +
    ts +
    bytes16To27 +
    delim +
    bytes32To39 +
    bytes40To159 +
    fp
  ).toUpperCase();
}

test('normalizeTokenInputToHex supports both 336-char Hex and Base64 encodings', () => {
  const hex168 = buildSignedLikeToken168Hex();
  assert.equal(hex168.length, 336);

  const fromHex = normalizeTokenInputToHex(`0x${hex168.slice(0, 8)} ${hex168.slice(8)}`);
  assert.equal(fromHex.inputFormat, 'hex');
  assert.equal(fromHex.hex, hex168);

  const rawBytes = Buffer.from(hex168, 'hex');
  const b64 = rawBytes.toString('base64');
  const fromB64 = normalizeTokenInputToHex(b64);
  assert.equal(fromB64.inputFormat, 'base64');
  assert.equal(fromB64.hex, hex168);
});

test('parsePayRangeTimestampHex decodes BCD and binary YYMMDDHHMMSS timestamps', () => {
  const bcd = parsePayRangeTimestampHex('261205143015');
  assert.equal(bcd.valid, true);
  assert.equal(bcd.encoding, 'bcd');
  assert.equal(bcd.iso, '2026-12-05T14:30:15.000Z');

  // Binary octets: 0x1A=26, 0x0C=12, 0x05=05, 0x0E=14, 0x1E=30, 0x0F=15
  const bin = parsePayRangeTimestampHex('1A0C050E1E0F');
  assert.equal(bin.valid, true);
  assert.equal(bin.encoding, 'binary');
  assert.equal(bin.iso, '2026-12-05T14:30:15.000Z');

  const bad = parsePayRangeTimestampHex('991399999999');
  assert.equal(bad.valid, false);
});

test('parseAndValidateToken168 passes all checks on a valid Gen2 168-byte frame within replay window', () => {
  const hex = buildSignedLikeToken168Hex({
    balanceFlag: '01',
    timestampHex: '261205120000',
    fingerprintHex: '4AE75705B9F9420E',
  });

  const parsed = parseAndValidateToken168(hex, {
    maxAgeHours: 24,
    hardwareGeneration: 'gen2',
    expectedFingerprintHex: '4AE75705B9F9420E',
    now: new Date('2026-12-05T14:00:00Z'),
  });

  assert.equal(parsed.byteLength, PAYRANGE_TOKEN_BYTE_LENGTH);
  assert.equal(parsed.isExact168Bytes, true);
  assert.equal(parsed.hasValidDelimiter, true);
  assert.equal(parsed.balanceFlagHex, '01');
  assert.equal(parsed.accountIdBcd, '1048293501');
  assert.equal(parsed.machineKeyHex, '1122334455667788');
  assert.equal(parsed.cryptoBlobByteLength, 120);
  assert.equal(parsed.machineFingerprintHex, '4AE75705B9F9420E');
  assert.equal(parsed.timestampAgeHours, 2);
  assert.equal(parsed.violationCount, 0);
  assert.equal(parsed.warningCount, 0);
  assert.equal(parsed.safeToDispatch, true);
  assert.equal(parsed.overallStatus, 'clear');

  const summary = buildToken168TelemetrySummary(parsed, {
    maxAgeHours: 24,
    hardwareGeneration: 'gen2',
  });
  assert.equal(summary.fingerprintMatched, true);
  assert.equal(summary.hasNonZeroCryptoBlob, true);
});

test('parseAndValidateToken168 flags replay expiration, delimiter corruption, Gen2 vs Gen1 balance flag, and fingerprint mismatch', () => {
  // 36 hours old -> violates 24h window, passes 48h window
  const staleHex = buildSignedLikeToken168Hex({
    balanceFlag: '00',
    timestampHex: '261204000000',
    delimiterHex: 'DEADBEEF',
    fingerprintHex: 'AABBCCDDEEFF0011',
  });

  const strictGen2 = parseAndValidateToken168(staleHex, {
    maxAgeHours: 24,
    hardwareGeneration: 'gen2',
    expectedFingerprintHex: '4AE75705B9F9420E',
    now: new Date('2026-12-05T12:00:00Z'),
  });

  assert.equal(strictGen2.safeToDispatch, false);
  assert.equal(strictGen2.overallStatus, 'violation');
  assert.equal(
    strictGen2.checks.find((c) => c.id === 'token_delimiter')?.status,
    'violation'
  );
  assert.equal(
    strictGen2.checks.find((c) => c.id === 'token_balance_flag')?.status,
    'violation'
  );
  assert.equal(
    strictGen2.checks.find((c) => c.id === 'token_timestamp_replay')?.status,
    'violation'
  );
  assert.equal(
    strictGen2.checks.find((c) => c.id === 'token_fingerprint_match')?.status,
    'violation'
  );

  // Switch to 48h window + Gen1 compatibility + matching delimiter & fingerprint
  const gen1Hex = buildSignedLikeToken168Hex({
    balanceFlag: '00',
    timestampHex: '261204000000',
    delimiterHex: PAYRANGE_TOKEN_DELIMITER_HEX,
    fingerprintHex: '4AE75705B9F9420E',
  });

  const gen1Check = parseAndValidateToken168(gen1Hex, {
    maxAgeHours: 48,
    hardwareGeneration: 'gen1',
    expectedFingerprintHex: '4AE75705B9F9420E',
    now: new Date('2026-12-05T12:00:00Z'),
  });
  assert.equal(gen1Check.safeToDispatch, true);
  assert.equal(
    gen1Check.checks.find((c) => c.id === 'token_balance_flag')?.status,
    'warn'
  );
  assert.equal(
    gen1Check.checks.find((c) => c.id === 'token_timestamp_replay')?.status,
    'pass'
  );
});

test('buildStructuralSampleToken168Hex produces an unsigned 168-byte frame that blocks live BLE dispatch', () => {
  const sample = buildStructuralSampleToken168Hex({
    fingerprintHex: '483B00FEFFE8797C',
    now: new Date('2026-12-05T14:00:00Z'),
  });
  assert.equal(sample.length, 336);

  const parsed = parseAndValidateToken168(sample, {
    expectedFingerprintHex: '483B00FEFFE8797C',
    now: new Date('2026-12-05T14:05:00Z'),
  });
  assert.equal(parsed.isExact168Bytes, true);
  assert.equal(parsed.hasValidDelimiter, true);
  assert.equal(
    parsed.checks.find((c) => c.id === 'token_crypto_blob')?.status,
    'violation'
  );
  assert.equal(parsed.safeToDispatch, false);
});

test('validateCustomOperatorBackendUrl enforces HTTPS and blocks loopback, private IPs, and metadata hosts', () => {
  assert.equal(
    validateCustomOperatorBackendUrl('https://api.payrange.com/operator/v1/sessions').valid,
    true
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://fleet-ops.example.com/v1/sessions').valid,
    true
  );

  // Blocked schemes & hosts
  assert.equal(
    validateCustomOperatorBackendUrl('http://api.payrange.com/operator/v1/sessions').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://localhost:8443/sessions').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://127.0.0.1/sessions').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://169.254.169.254/latest/meta-data/').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://10.0.0.5/sessions').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://192.168.1.10/sessions').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://metadata.google.internal/computeMetadata/v1/').valid,
    false
  );
  assert.equal(
    validateCustomOperatorBackendUrl('https://user:pass@api.payrange.com/operator/v1/sessions').valid,
    false
  );
});
