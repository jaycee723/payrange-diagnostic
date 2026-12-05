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
