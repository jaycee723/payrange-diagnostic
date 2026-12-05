import {
  BLE_UUIDS,
  ScannedBleDevice,
  parseBluKeyCapabilityMap,
} from '../services/webBluetoothService';
import {
  MachineCycleSetting,
  SavedMachineProfile,
} from './profileStorage';
import {
  BluKeyHardwareModelId,
  inferBluKeyHardwareModel,
} from '../data/payrangeCommercialSpecs';

export const DEFAULT_WASHER_CYCLES: MachineCycleSetting[] = [
  {
    opcode: '0x0218',
    name: 'Normal Wash',
    inventoryItem: '11oz Detergent Dispense',
    defaultDurationMinutes: 32,
    waterOrHeat: 'Warm Wash / Cold Rinse',
    description: 'Everyday cottons, linens, and mixed laundry loads.',
  },
  {
    opcode: '0x001A',
    name: 'Delicate & Wool',
    inventoryItem: '1 L Gentle Water Soak',
    defaultDurationMinutes: 28,
    waterOrHeat: 'Cold Wash / Gentle Agitation',
    description: 'Silks, woolens, activewear, and delicate garments.',
  },
  {
    opcode: '0x001D',
    name: 'Heavy Duty & Bedding',
    inventoryItem: '16oz Deep Clean Load',
    defaultDurationMinutes: 44,
    waterOrHeat: 'Hot Wash / Max Spin',
    description: 'Comforters, jeans, towels, and heavily soiled items.',
  },
];

export const DEFAULT_DRYER_CYCLES: MachineCycleSetting[] = [
  {
    opcode: '0x0218',
    name: 'Standard Cotton Dry',
    inventoryItem: '11oz Anti-Static Softener',
    defaultDurationMinutes: 45,
    waterOrHeat: 'High Heat Tumble',
    description: 'Standard cottons, sheets, and daily mixed laundry.',
  },
  {
    opcode: '0x001A',
    name: 'Delicate Low Heat Dry',
    inventoryItem: '1 L Steam Moisture Refresh',
    defaultDurationMinutes: 35,
    waterOrHeat: 'Gentle Low Heat',
    description: 'Delicates, knitwear, and athletic fabrics.',
  },
  {
    opcode: '0x001D',
    name: 'Heavy Bulky Towels',
    inventoryItem: '16oz Heavy Tumble',
    defaultDurationMinutes: 55,
    waterOrHeat: 'Maximum Heat',
    description: 'Thick bath towels, fleece, blankets, and denim.',
  },
];

export function resolveMachineCycles(options: {
  capabilityHex?: string | null;
  activeProfile?: SavedMachineProfile | null;
  applianceType: 'washer' | 'dryer' | 'unknown';
}): MachineCycleSetting[] {
  if (options.capabilityHex) {
    const parsed = parseBluKeyCapabilityMap(options.capabilityHex);
    if (parsed.cycles.length > 0) return parsed.cycles;
  }
  if (options.activeProfile && options.activeProfile.supportedCycles.length > 0) {
    return options.activeProfile.supportedCycles;
  }
  return options.applianceType === 'dryer' ? DEFAULT_DRYER_CYCLES : DEFAULT_WASHER_CYCLES;
}

export function buildMachineProfile(params: {
  device: ScannedBleDevice;
  customName: string;
  applianceType: 'washer' | 'dryer' | 'unknown';
  hardwareModel?: BluKeyHardwareModelId;
  discoveredServiceUuids: string[];
  cycles: MachineCycleSetting[];
  serialNumberOverride?: string;
  supportNotes?: string;
}): SavedMachineProfile {
  const {
    device,
    customName,
    applianceType,
    hardwareModel,
    discoveredServiceUuids,
    cycles,
    serialNumberOverride,
    supportNotes,
  } = params;
  const serviceList =
    device.discoveredServiceUuids.length > 0
      ? device.discoveredServiceUuids
      : discoveredServiceUuids;

  const resolvedSerial =
    (serialNumberOverride && serialNumberOverride.trim()) ||
    device.serialNumber ||
    'Not Exposed';

  return {
    id: `profile-${device.id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    bleDeviceId: device.id,
    customName: customName.trim() || device.name || 'PayRange BluKey Machine',
    applianceType,
    hardwareModel: hardwareModel || inferBluKeyHardwareModel(applianceType),
    localName: device.name,
    macAddress: device.macAddress || device.id,
    systemId: device.systemIdHex || 'Not Exposed by Peripheral',
    serialNumber: resolvedSerial,
    modelNumber: device.modelNumber || 'Not Exposed',
    firmwareRev: device.firmwareRevision || 'Not Exposed',
    softwareRev: device.softwareRevision || 'Not Exposed',
    manufacturer: device.manufacturerName || 'PayRange',
    rssi: device.rssi,
    advertisedServiceUuid: device.hasPayRangeService
      ? BLE_UUIDS.APP_SERVICE
      : serviceList[0] || 'Generic BLE',
    discoveredServiceUuids: serviceList,
    capabilityHex: device.capabilityHex || '',
    supportedCycles: cycles,
    watchdogLimitSeconds: 10.56,
    supportNotes: supportNotes?.trim() || '',
    lastConnectedAt: new Date().toISOString(),
  };
}
