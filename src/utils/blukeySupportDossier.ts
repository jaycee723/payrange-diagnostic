import {
  BLE_UUIDS,
  LiveGattService,
  ScannedBleDevice,
} from '../services/webBluetoothService';
import { SavedMachineProfile } from './profileStorage';
import { BLUKEY_METADATA } from '../data/blukeyGattDatabase';
import {
  BluKeyHardwareModelId,
  PAYRANGE_COMMERCIAL_SPECS,
  getHardwareModelLabel,
  inferBluKeyHardwareModel,
} from '../data/payrangeCommercialSpecs';

export type GeminiBluKeyTask =
  | 'diagnostic_profile'
  | 'wash_start'
  | 'dry_start'
  | 'support_dossier';

export interface CharacteristicTelemetrySummary {
  uuid: string;
  label: string;
  valueHex: string;
  valueUtf8: string;
  properties: string[];
}

export interface BluKeyTelemetrySnapshot {
  deviceName: string;
  serialNumber: string | null;
  modelNumber: string | null;
  macAddress: string | null;
  systemIdHex: string | null;
  manufacturerName: string | null;
  firmwareRevision: string | null;
  softwareRevision: string | null;
  applianceType: 'washer' | 'dryer' | 'unknown';
  hardwareModel: BluKeyHardwareModelId;
  capabilityHex: string | null;
  machineStatusHex: string | null;
  sessionNonceHex: string | null;
  interlockHex: string | null;
  rssi: number | null;
  hasPayRangeService: boolean;
  discoveredServiceUuids: string[];
  characteristicsSummary: CharacteristicTelemetrySummary[];
  capturedAt: string;
  source: 'live_ble' | 'saved_profile' | 'reference_capture';
}

export interface GeminiBluKeyAnalysisResult {
  summary: string;
  decodedHardwareProfile: {
    deviceIdentity: string;
    serialStatus: string;
    firmwareAssessment: string;
    capabilityDecode: string[];
    detectedGattHighlights: string[];
  };
  healthAndInterlockAssessment: {
    readinessStatus: string;
    rfSignalGuidance: string;
    watchdogRiskNotes: string;
    recommendedNextChecks: string[];
  };
  authorizedCommandPlan: {
    targetTaskLabel: string;
    targetWriteCharacteristic: string;
    nonceCharacteristic: string;
    watchdogWindowSeconds: number;
    operatorApiRequestTemplateJson: string;
    stepByStepHandshake: string[];
    authorizationNote: string;
  };
  payRangeSupportDossier: {
    emailRecipient: string;
    emailSubject: string;
    emailBody: string;
    capturedIdentifiersChecklist: {
      field: string;
      value: string;
      status: string;
    }[];
  };
}

export function buildTelemetrySnapshotFromDevice(
  device: ScannedBleDevice,
  services: LiveGattService[]
): BluKeyTelemetrySnapshot {
  const characteristicsSummary: CharacteristicTelemetrySummary[] = [];
  for (const svc of services) {
    for (const ch of svc.characteristics) {
      const props: string[] = [];
      if (ch.properties.read) props.push('read');
      if (ch.properties.write) props.push('write');
      if (ch.properties.writeWithoutResponse) props.push('writeNoResp');
      if (ch.properties.notify) props.push('notify');
      if (ch.properties.indicate) props.push('indicate');
      characteristicsSummary.push({
        uuid: ch.uuid,
        label: ch.label,
        valueHex: ch.valueHex,
        valueUtf8: ch.valueUtf8,
        properties: props,
      });
    }
  }

  return {
    deviceName: device.name,
    serialNumber: device.serialNumber,
    modelNumber: device.modelNumber,
    macAddress: device.macAddress,
    systemIdHex: device.systemIdHex,
    manufacturerName: device.manufacturerName,
    firmwareRevision: device.firmwareRevision,
    softwareRevision: device.softwareRevision,
    applianceType: device.applianceType,
    hardwareModel: inferBluKeyHardwareModel(device.applianceType),
    capabilityHex: device.capabilityHex,
    machineStatusHex: device.machineStatusHex,
    sessionNonceHex: device.sessionNonceHex,
    interlockHex: device.interlockHex,
    rssi: device.rssi,
    hasPayRangeService: device.hasPayRangeService,
    discoveredServiceUuids:
      device.discoveredServiceUuids.length > 0
        ? device.discoveredServiceUuids
        : services.map((s) => s.uuid),
    characteristicsSummary,
    capturedAt: new Date().toISOString(),
    source: 'live_ble',
  };
}

export function buildTelemetrySnapshotFromProfile(
  profile: SavedMachineProfile
): BluKeyTelemetrySnapshot {
  return {
    deviceName: profile.customName || profile.localName,
    serialNumber:
      profile.serialNumber && profile.serialNumber !== 'Not Exposed'
        ? profile.serialNumber
        : null,
    modelNumber:
      profile.modelNumber && profile.modelNumber !== 'Not Exposed'
        ? profile.modelNumber
        : null,
    macAddress: profile.macAddress || null,
    systemIdHex:
      profile.systemId && !profile.systemId.startsWith('Not Exposed')
        ? profile.systemId
        : null,
    manufacturerName: profile.manufacturer || 'PayRange',
    firmwareRevision:
      profile.firmwareRev && profile.firmwareRev !== 'Not Exposed'
        ? profile.firmwareRev
        : null,
    softwareRevision:
      profile.softwareRev && profile.softwareRev !== 'Not Exposed'
        ? profile.softwareRev
        : null,
    applianceType: profile.applianceType,
    hardwareModel: profile.hardwareModel || inferBluKeyHardwareModel(profile.applianceType),
    capabilityHex: profile.capabilityHex || null,
    machineStatusHex: null,
    sessionNonceHex: null,
    interlockHex: null,
    rssi: profile.rssi,
    hasPayRangeService:
      profile.advertisedServiceUuid.toLowerCase() === BLE_UUIDS.APP_SERVICE ||
      Boolean(
        profile.discoveredServiceUuids?.some(
          (u) => u.toLowerCase() === BLE_UUIDS.APP_SERVICE
        )
      ),
    discoveredServiceUuids: profile.discoveredServiceUuids || [
      profile.advertisedServiceUuid,
    ],
    characteristicsSummary: [],
    capturedAt: profile.lastConnectedAt || new Date().toISOString(),
    source: 'saved_profile',
  };
}

export function buildReferenceBluKeySnapshot(): BluKeyTelemetrySnapshot {
  return {
    deviceName: BLUKEY_METADATA.localName,
    serialNumber: null,
    modelNumber: 'BluKey Commercial Laundry Dongle',
    macAddress: BLUKEY_METADATA.macAddress,
    systemIdHex: BLUKEY_METADATA.systemId,
    manufacturerName: BLUKEY_METADATA.manufacturerName,
    firmwareRevision: BLUKEY_METADATA.firmwareRevision,
    softwareRevision: BLUKEY_METADATA.softwareRevision,
    applianceType: 'washer',
    hardwareModel: 'blukey_pulse',
    capabilityHex: '01000218001A001C001D001F0021002200',
    machineStatusHex: '01',
    sessionNonceHex: null,
    interlockHex: '01',
    rssi: BLUKEY_METADATA.rssiSample,
    hasPayRangeService: true,
    discoveredServiceUuids: [
      BLE_UUIDS.APP_SERVICE,
      BLE_UUIDS.DEVICE_INFO_SERVICE,
      BLE_UUIDS.BLUERADIOS_SERIAL_SERVICE,
    ],
    characteristicsSummary: [
      {
        uuid: BLE_UUIDS.CAPABILITY_MAP,
        label: 'Machine Capability Vector',
        valueHex: '01000218001A001C001D001F0021002200',
        valueUtf8: '',
        properties: ['read'],
      },
      {
        uuid: BLE_UUIDS.MACHINE_STATUS,
        label: 'Machine Operational Status',
        valueHex: '01',
        valueUtf8: '',
        properties: ['read', 'notify'],
      },
      {
        uuid: BLE_UUIDS.SESSION_NONCE,
        label: 'Session Challenge Nonce',
        valueHex: '',
        valueUtf8: '',
        properties: ['read'],
      },
      {
        uuid: BLE_UUIDS.COMMAND_ACTIVATION,
        label: 'Activation / Vend Command Pipe',
        valueHex: '',
        valueUtf8: '',
        properties: ['write'],
      },
      {
        uuid: BLE_UUIDS.HARDWARE_INTERLOCK,
        label: 'Hardware Interlock State',
        valueHex: '01',
        valueUtf8: '',
        properties: ['read', 'notify'],
      },
    ],
    capturedAt: 'Captured Reference Baseline',
    source: 'reference_capture',
  };
}

export function buildPayRangeSupportTextExport(
  profiles: SavedMachineProfile[]
): string {
  const generatedAt = new Date().toISOString();
  const header = [
    'PAYRANGE OPERATOR / PARTNER SUPPORT — BLUKEY HARDWARE REGISTRY',
    `Generated: ${generatedAt}`,
    `Total Registered BluKey Devices: ${profiles.length}`,
    'Support Contact: support@payrange.com | https://manage.payrange.com',
    '----------------------------------------------------------------',
  ];

  if (profiles.length === 0) {
    return [
      ...header,
      'No BluKey devices saved yet. Connect a BluKey peripheral in the Machines tab and click "Save Machine" to capture its Serial Number, System ID, MAC Address, and Firmware revision.',
    ].join('\n');
  }

  const entries = profiles.map((p, idx) =>
    [
      `Device #${idx + 1}: ${p.customName} (${p.applianceType.toUpperCase()})`,
      `  Hardware Interface Model:     ${getHardwareModelLabel(p.hardwareModel)}`,
      `  Serial Number (2A25 / Label): ${p.serialNumber || 'Not Captured — check physical BluKey sticker'}`,
      `  Model Number (2A24):          ${p.modelNumber || 'Not Exposed'}`,
      `  System ID (2A23):             ${p.systemId}`,
      `  MAC Address:                  ${p.macAddress}`,
      `  Manufacturer (2A29):          ${p.manufacturer}`,
      `  Firmware Rev (2A26):          ${p.firmwareRev}`,
      `  Software Rev (2A28):          ${p.softwareRev}`,
      `  Capability Vector (99564A02): ${p.capabilityHex || 'Not Captured'}`,
      `  Primary Service UUID:         ${p.advertisedServiceUuid}`,
      `  Last RSSI:                    ${p.rssi !== null ? `${p.rssi} dBm` : 'N/A'}`,
      `  Last Profiled At:             ${p.lastConnectedAt}`,
      p.supportNotes ? `  Operator Notes:               ${p.supportNotes}` : null,
    ]
      .filter(Boolean)
      .join('\n')
  );

  return [...header, ...entries].join('\n\n');
}

export function buildPayRangeSupportJsonBundle(
  profiles: SavedMachineProfile[]
) {
  return {
    schemaVersion: '1.1',
    generatedAt: new Date().toISOString(),
    supportContact: 'support@payrange.com',
    portalUrl: 'https://manage.payrange.com',
    commercialApiSpec: {
      protocol: PAYRANGE_COMMERCIAL_SPECS.api.protocol,
      baseEndpoint: PAYRANGE_COMMERCIAL_SPECS.api.baseEndpoint,
      noncePaths: PAYRANGE_COMMERCIAL_SPECS.api.noncePaths,
      tokenCharacteristic: PAYRANGE_COMMERCIAL_SPECS.tokenFormat.characteristicShort,
      frameFormat: PAYRANGE_COMMERCIAL_SPECS.tokenFormat.frameFormat,
      signatureMethod: PAYRANGE_COMMERCIAL_SPECS.tokenFormat.signatureMethod,
    },
    deviceCount: profiles.length,
    devices: profiles.map((p) => ({
      id: p.id,
      bleDeviceId: p.bleDeviceId,
      customName: p.customName,
      localName: p.localName,
      applianceType: p.applianceType,
      hardwareModel: p.hardwareModel || inferBluKeyHardwareModel(p.applianceType),
      hardwareModelLabel: getHardwareModelLabel(p.hardwareModel),
      serialNumber: p.serialNumber || null,
      modelNumber: p.modelNumber || null,
      macAddress: p.macAddress,
      systemId: p.systemId,
      manufacturer: p.manufacturer,
      firmwareRev: p.firmwareRev,
      softwareRev: p.softwareRev,
      capabilityHex: p.capabilityHex || '',
      advertisedServiceUuid: p.advertisedServiceUuid,
      discoveredServiceUuids: p.discoveredServiceUuids || [],
      supportedCycles: p.supportedCycles || [],
      rssi: p.rssi,
      watchdogLimitSeconds: p.watchdogLimitSeconds,
      supportNotes: p.supportNotes || '',
      lastConnectedAt: p.lastConnectedAt,
    })),
  };
}
