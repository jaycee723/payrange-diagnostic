import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OPTIONAL_BLE_SERVICES,
  detectBleEnvironmentFrom,
  parseEui64SystemId,
  parseBluKeyCapabilityMap,
  hexToUint8Array,
} from './webBluetoothService';
import { getRssiMetrics } from '../utils/rssiUtils';

test('detectBleEnvironmentFrom identifies iOS Safari with Beacio namespace and extended APIs', () => {
  const fakeWin = {
    isSecureContext: true,
    self: {},
    top: null as any,
  };
  fakeWin.top = fakeWin.self;

  const fakeNav = {
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    bluetooth: {
      requestDevice: async () => ({}),
      getDevices: async () => [],
      requestLEScan: async () => ({ stop: () => {} }),
    },
    beacio: {
      backgroundSync: {
        requestBackgroundConnection: async () => {},
      },
    },
  };

  const env = detectBleEnvironmentFrom(fakeWin, fakeNav);
  assert.equal(env.isIOS, true);
  assert.equal(env.isSafari, true);
  assert.equal(env.isBeacio, true);
  assert.equal(env.hasBeacioNamespace, true);
  assert.equal(env.hasBeacioBackgroundSync, true);
  assert.equal(env.hasRequestLEScan, true);
  assert.equal(env.hasWebBluetooth, true);
  assert.equal(env.browserLabel, 'Safari + Beacio (iOS)');
});

test('detectBleEnvironmentFrom identifies iOS Safari with Beacio injecting navigator.bluetooth only', () => {
  const selfObj = {};
  const fakeWin = { isSecureContext: true, self: selfObj, top: selfObj };
  const fakeNav = {
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    bluetooth: {
      requestDevice: async () => ({}),
    },
  };

  const env = detectBleEnvironmentFrom(fakeWin, fakeNav);
  assert.equal(env.isIOS, true);
  assert.equal(env.isBeacio, true);
  assert.equal(env.hasWebBluetooth, true);
  assert.equal(env.browserLabel, 'Safari + Beacio (iOS)');
});

test('detectBleEnvironmentFrom identifies iOS Safari before Beacio is enabled', () => {
  const selfObj = {};
  const fakeWin = { isSecureContext: true, self: selfObj, top: selfObj };
  const fakeNav = {
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
  };

  const env = detectBleEnvironmentFrom(fakeWin, fakeNav);
  assert.equal(env.isIOS, true);
  assert.equal(env.isSafari, true);
  assert.equal(env.isBeacio, false);
  assert.equal(env.hasWebBluetooth, false);
  assert.equal(env.browserLabel, 'Safari on iOS');
});

test('detectBleEnvironmentFrom identifies Android Chrome accurately', () => {
  const selfObj = {};
  const fakeWin = { isSecureContext: true, self: selfObj, top: selfObj };
  const fakeNav = {
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
    platform: 'Linux armv81',
    maxTouchPoints: 5,
    bluetooth: {
      requestDevice: async () => ({}),
    },
  };

  const env = detectBleEnvironmentFrom(fakeWin, fakeNav);
  assert.equal(env.isAndroid, true);
  assert.equal(env.isBeacio, false);
  assert.equal(env.hasWebBluetooth, true);
  assert.equal(env.browserLabel, 'Chrome on Android');
});

test('OPTIONAL_BLE_SERVICES contains only deduplicated lowercase 128-bit UUID strings', () => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const seen = new Set<string>();
  for (const svc of OPTIONAL_BLE_SERVICES) {
    assert.equal(typeof svc, 'string');
    assert.match(svc, uuidRegex);
    assert.equal(seen.has(svc), false, `Duplicate service UUID found: ${svc}`);
    seen.add(svc);
  }
});

test('parseEui64SystemId, parseBluKeyCapabilityMap, hexToUint8Array, and getRssiMetrics work accurately', () => {
  assert.equal(parseEui64SystemId('483B00FEFFE8797C'), '48:3B:00:E8:79:7C');

  const cap = parseBluKeyCapabilityMap('00000218001A001D');
  assert.equal(cap.applianceType, 'washer');
  assert.equal(cap.cycles.length, 3);
  assert.equal(cap.cycles[0].inventoryItem, '11oz Detergent Dispense');
  assert.equal(cap.cycles[1].inventoryItem, '1 L Gentle Water Soak');

  const bytes = hexToUint8Array('0x01 02 A5');
  assert.deepEqual(Array.from(bytes), [1, 2, 165]);

  const optimal = getRssiMetrics(-55);
  assert.equal(optimal.tier, 'Optimal');
  assert.equal(optimal.bars, 4);

  const weak = getRssiMetrics(-90);
  assert.equal(weak.tier, 'Weak');
  assert.equal(weak.bars, 1);
});

test('PAYRANGE_DOMAIN_SECURITY and validateOperatorEndpointSecurity enforce HTTPS/TLSv1.3 transport', async () => {
  const { PAYRANGE_DOMAIN_SECURITY, PAYRANGE_DOMAIN_SECURITY_YAML, validateOperatorEndpointSecurity } =
    await import('../data/payrangeDomainSecurity');

  assert.equal(PAYRANGE_DOMAIN_SECURITY.generated, '2026-07-20');
  assert.equal(PAYRANGE_DOMAIN_SECURITY.hosts[0].host, 'payrange.com');
  assert.equal(PAYRANGE_DOMAIN_SECURITY.hosts[0].tls_version, 'TLSv1.3');
  assert.equal(PAYRANGE_DOMAIN_SECURITY.hosts[0].hsts_max_age, 31536000);
  assert.equal(PAYRANGE_DOMAIN_SECURITY.domains[0].dmarc_policy, 'none');
  assert.match(PAYRANGE_DOMAIN_SECURITY_YAML, /tls_version: TLSv1\.3/);

  const httpsPayRange = validateOperatorEndpointSecurity('https://api.payrange.com/v1/vend/sign');
  assert.equal(httpsPayRange.valid, true);
  assert.equal(httpsPayRange.isHttps, true);
  assert.equal(httpsPayRange.isPayRangeDomain, true);

  const insecureHttp = validateOperatorEndpointSecurity('http://api.payrange.com/v1/vend/sign');
  assert.equal(insecureHttp.valid, false);
  assert.equal(insecureHttp.isHttps, false);

  const localDev = validateOperatorEndpointSecurity('http://localhost:8080/sign');
  assert.equal(localDev.valid, true);
});

test('evaluateGattAgainstDomainSecurity validates BluKey GATT signature and flags protocol violations', async () => {
  const { evaluateGattAgainstDomainSecurity } = await import('../data/payrangeDomainSecurity');

  // 1. Valid BluKey GATT signature with HTTPS endpoint (post-cert-probe date)
  const validReport = evaluateGattAgainstDomainSecurity({
    source: 'live_ble',
    deviceName: 'PayRange BluKey #4',
    serviceUuids: [
      'da2b84f1-6279-48de-bdc0-afbea0226079',
      '0000180a-0000-1000-8000-00805f9b34fb',
    ],
    characteristicUuids: [
      'bf03260c-7205-4c25-af43-93b1c299d159',
      '18cda784-4bd3-4370-85bb-bfed91ec86af',
      'a87988b9-2437-498c-947f-8700f8e9e862',
    ],
    writableCharacteristicUuids: ['bf03260c-7205-4c25-af43-93b1c299d159'],
    systemIdHex: '483B00FEFFE8797C',
    serialNumber: 'BK-904182',
    sessionNonceHex: 'A1B2C3D4E5F60708',
    machineStatusHex: '01',
    operatorEndpointUrl: 'https://api.payrange.com/operator/v1/sessions',
    browserIsSecureContext: true,
    now: new Date('2026-12-05T14:00:00Z'),
  });

  assert.equal(validReport.safeToSendPayload, true);
  assert.equal(validReport.violationCount, 0);
  assert.equal(validReport.overallStatus, 'warning');
  assert.equal(
    validReport.checks.find((c) => c.id === 'gatt_primary_service')?.status,
    'pass'
  );
  assert.equal(
    validReport.checks.find((c) => c.id === 'gatt_token_pipe')?.status,
    'pass'
  );
  assert.equal(
    validReport.checks.find((c) => c.id === 'gatt_session_nonce')?.status,
    'pass'
  );
  assert.equal(
    validReport.checks.find((c) => c.id === 'domain_https_tls')?.status,
    'pass'
  );
  // Real PAYRANGE_DOMAIN_SECURITY constraints: cert probe expiry & DNSSEC/CAA/DMARC advisories
  assert.equal(
    validReport.checks.find((c) => c.id === 'domain_cert_expiry')?.status,
    'warn'
  );
  assert.equal(
    validReport.checks.find((c) => c.id === 'domain_dns_trust')?.status,
    'warn'
  );

  // 2. Hard protocol violations: missing DA2B84F1, non-writable BF03260C, missing nonce, busy machine, HTTP endpoint, insecure context
  const violationReport = evaluateGattAgainstDomainSecurity({
    source: 'live_ble',
    deviceName: 'Unknown Peripheral',
    serviceUuids: ['0000180a-0000-1000-8000-00805f9b34fb'],
    characteristicUuids: ['bf03260c-7205-4c25-af43-93b1c299d159'],
    writableCharacteristicUuids: [],
    systemIdHex: null,
    serialNumber: null,
    sessionNonceHex: null,
    machineStatusHex: '02',
    operatorEndpointUrl: 'http://api.payrange.com/operator/v1/sessions',
    browserIsSecureContext: false,
    now: new Date('2026-08-01T12:00:00Z'),
  });

  assert.equal(violationReport.safeToSendPayload, false);
  assert.equal(violationReport.overallStatus, 'violation');
  assert.equal(violationReport.violationCount, 6);
  assert.equal(
    violationReport.checks.find((c) => c.id === 'gatt_primary_service')?.status,
    'violation'
  );
  assert.equal(
    violationReport.checks.find((c) => c.id === 'gatt_token_pipe')?.status,
    'violation'
  );
  assert.equal(
    violationReport.checks.find((c) => c.id === 'gatt_session_nonce')?.status,
    'violation'
  );
  assert.equal(
    violationReport.checks.find((c) => c.id === 'gatt_machine_readiness')?.status,
    'violation'
  );
  assert.equal(
    violationReport.checks.find((c) => c.id === 'domain_https_tls')?.status,
    'violation'
  );
  assert.equal(
    violationReport.checks.find((c) => c.id === 'browser_secure_context')?.status,
    'violation'
  );
  // On 2026-08-01, cert expires Sep 25 2026 (>30 days out) -> pass
  assert.equal(
    violationReport.checks.find((c) => c.id === 'domain_cert_expiry')?.status,
    'pass'
  );
});

