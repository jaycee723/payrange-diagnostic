import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WASHER_CYCLES,
  DEFAULT_DRYER_CYCLES,
  resolveMachineCycles,
  buildMachineProfile,
} from './machinePresets';
import {
  buildTelemetrySnapshotFromDevice,
  buildPayRangeSupportTextExport,
  buildPayRangeSupportJsonBundle,
} from './blukeySupportDossier';
import {
  PAYRANGE_COMMERCIAL_SPECS,
  parseTlvFrameHex,
  inferBluKeyHardwareModel,
  getHardwareModelLabel,
} from '../data/payrangeCommercialSpecs';
import { BLE_UUIDS, ScannedBleDevice } from '../services/webBluetoothService';

test('default washer and dryer presets preserve normalized inventory capitalization', () => {
  assert.equal(DEFAULT_WASHER_CYCLES[0].inventoryItem, '11oz Detergent Dispense');
  assert.equal(DEFAULT_WASHER_CYCLES[1].inventoryItem, '1 L Gentle Water Soak');
  assert.equal(DEFAULT_DRYER_CYCLES[0].inventoryItem, '11oz Anti-Static Softener');
  assert.equal(DEFAULT_DRYER_CYCLES[1].inventoryItem, '1 L Steam Moisture Refresh');
});

test('resolveMachineCycles prefers live capabilityHex over profile and defaults', () => {
  const fromCap = resolveMachineCycles({
    capabilityHex: '00000218001A',
    activeProfile: null,
    applianceType: 'dryer',
  });
  assert.equal(fromCap.length, 2);
  assert.equal(fromCap[0].name, 'Normal Wash');

  const fromDryerDefault = resolveMachineCycles({
    capabilityHex: null,
    activeProfile: null,
    applianceType: 'dryer',
  });
  assert.equal(fromDryerDefault[0].name, 'Standard Cotton Dry');
});

test('buildMachineProfile persists BluKey serial number, hardware model, and PayRange support notes', () => {
  const mockScanned: ScannedBleDevice = {
    id: 'dev-123/abc',
    name: 'PayRange Washer',
    rawDevice: {},
    connected: true,
    rssi: -58,
    txPower: -55,
    rssiHistory: [-60, -58],
    isWatchingAdvertisements: true,
    rssiWatchError: null,
    lastSeenAt: '12:00:00',
    macAddress: '48:3B:00:E8:79:7C',
    systemIdHex: '483B00FEFFE8797C',
    serialNumber: 'BK-9014822',
    modelNumber: 'BluKey-Pulse',
    manufacturerName: 'PayRange',
    firmwareRevision: '5',
    softwareRevision: 'Jul 26 2017',
    capabilityHex: '00000218',
    applianceType: 'washer',
    machineStatusHex: '01',
    sessionNonceHex: 'AABBCCDDEEFF00112233',
    interlockHex: '01',
    hasPayRangeService: true,
    discoveredServiceUuids: ['da2b84f1-6279-48de-bdc0-afbea0226079'],
  };

  const profile = buildMachineProfile({
    device: mockScanned,
    customName: 'Utility Washer #1',
    applianceType: 'washer',
    hardwareModel: 'blukey_pulse',
    discoveredServiceUuids: mockScanned.discoveredServiceUuids,
    cycles: DEFAULT_WASHER_CYCLES,
    supportNotes: 'Building A laundry room, Speed Queen washer',
  });

  assert.equal(profile.id, 'profile-dev-123abc');
  assert.equal(profile.customName, 'Utility Washer #1');
  assert.equal(profile.hardwareModel, 'blukey_pulse');
  assert.equal(profile.serialNumber, 'BK-9014822');
  assert.equal(profile.modelNumber, 'BluKey-Pulse');
  assert.equal(profile.macAddress, '48:3B:00:E8:79:7C');
  assert.equal(profile.supportNotes, 'Building A laundry room, Speed Queen washer');
  assert.equal(profile.rssi, -58);
  assert.equal(profile.supportedCycles.length, 3);

  const snapshot = buildTelemetrySnapshotFromDevice(mockScanned, []);
  assert.equal(snapshot.serialNumber, 'BK-9014822');
  assert.equal(snapshot.hardwareModel, 'blukey_pulse');
  assert.equal(snapshot.source, 'live_ble');
  assert.equal(snapshot.sessionNonceHex, 'AABBCCDDEEFF00112233');

  const supportText = buildPayRangeSupportTextExport([profile]);
  assert.match(supportText, /BK-9014822/);
  assert.match(supportText, /BluKey Pulse/);
  assert.match(supportText, /483B00FEFFE8797C/);
  assert.match(supportText, /support@payrange\.com/);

  const supportJson = buildPayRangeSupportJsonBundle([profile]);
  assert.equal(supportJson.deviceCount, 1);
  assert.equal(supportJson.commercialApiSpec.baseEndpoint, 'https://api.payrange.com');
  assert.equal(supportJson.commercialApiSpec.signatureMethod, 'HMAC-SHA256');
  assert.equal(supportJson.devices[0].hardwareModel, 'blukey_pulse');
});

test('PAYRANGE_COMMERCIAL_SPECS and parseTlvFrameHex validate TLV frames and BluKey hardware models', () => {
  assert.equal(PAYRANGE_COMMERCIAL_SPECS.api.baseEndpoint, 'https://api.payrange.com');
  assert.equal(PAYRANGE_COMMERCIAL_SPECS.tokenFormat.characteristicShort, 'BF03260C');
  assert.equal(PAYRANGE_COMMERCIAL_SPECS.tokenFormat.signatureMethod, 'HMAC-SHA256');
  assert.equal(BLE_UUIDS.COMMAND_ACTIVATION_ALT, '0000bf03-260c-4c25-af43-93b1c299d159');

  assert.equal(inferBluKeyHardwareModel('washer'), 'blukey_pulse');
  assert.equal(inferBluKeyHardwareModel('vending'), 'blukey_plus_mdb');
  assert.match(getHardwareModelLabel('blukey_plus_mdb'), /MDB Level 2\/3/);

  const validTlv = parseTlvFrameHex('0102A5B60204DEADBEEF');
  assert.equal(validTlv.valid, true);
  assert.equal(validTlv.totalBytes, 10);
  assert.equal(validTlv.fields.length, 2);
  assert.equal(validTlv.fields[0].tagHex, '0x01');
  assert.equal(validTlv.fields[0].length, 2);
  assert.equal(validTlv.fields[0].valueHex, 'A5B6');
  assert.equal(validTlv.fields[1].tagHex, '0x02');
  assert.equal(validTlv.fields[1].valueHex, 'DEADBEEF');

  const invalidTlv = parseTlvFrameHex('0105AABB');
  assert.equal(invalidTlv.valid, false);
  assert.match(invalidTlv.error || '', /exceeding frame length/);
});

test('assembleTlvFrame builds byte-exact PayRange Proprietary TLV hex frames with signature slot tracking', async () => {
  const { assembleTlvFrame } = await import('../data/payrangeCommercialSpecs');

  const assembled = assembleTlvFrame([
    {
      tagHex: '0x01',
      fieldName: 'Protocol Version',
      valueHex: '01',
      purpose: 'PayRange TLV v1',
    },
    {
      tagHex: '02',
      fieldName: 'Cycle Opcode',
      valueHex: '0218',
      purpose: 'Normal Wash cycle',
    },
    {
      tagHex: 'FE',
      fieldName: 'HMAC-SHA256 Signature Slot',
      valueHex: '00'.repeat(32),
      purpose: 'Populated by authorized PayRange REST API',
      requiresServerSignature: true,
    },
  ]);

  assert.equal(assembled.valid, true);
  assert.equal(assembled.hasUnsignedSignatureSlot, true);
  assert.equal(assembled.fields.length, 3);
  assert.equal(assembled.totalBytes, 3 + 4 + 34);
  assert.equal(assembled.frameHex.startsWith('01010102020218FE20'), true);

  const parsedBack = parseTlvFrameHex(assembled.frameHex);
  assert.equal(parsedBack.valid, true);
  assert.equal(parsedBack.fields.length, 3);
  assert.equal(parsedBack.fields[1].valueHex, '0218');
  assert.equal(parsedBack.fields[2].tagHex, '0xFE');
  assert.equal(parsedBack.fields[2].length, 32);
});
