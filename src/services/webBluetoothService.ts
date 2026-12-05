/**
 * Real W3C Web Bluetooth API Service
 * Supports Android (Chrome, Edge, Samsung Internet, Opera), Desktop (Chrome, Edge),
 * and iOS (Bluefy – Web BLE Browser & WebBLE backed by iOS CoreBluetooth).
 */

import { MachineCycleSetting } from '../utils/profileStorage';

// Core PayRange / BluKey & Standard BLE Service UUIDs (lowercase required by Web Bluetooth spec)
export const BLE_UUIDS = {
  // Services
  APP_SERVICE: 'da2b84f1-6279-48de-bdc0-afbea0226079',
  DEVICE_INFO_SERVICE: '0000180a-0000-1000-8000-00805f9b34fb',
  BLUERADIOS_SERIAL_SERVICE: '00001016-d102-11e1-9b23-00025b00a5a5',
  BATTERY_SERVICE: '0000180f-0000-1000-8000-00805f9b34fb',
  GENERIC_ACCESS_SERVICE: '00001800-0000-1000-8000-00805f9b34fb',
  GENERIC_ATTRIBUTE_SERVICE: '00001801-0000-1000-8000-00805f9b34fb',
  NORDIC_UART_SERVICE: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',

  // PayRange Application Characteristics
  CAPABILITY_MAP: '99564a02-dc01-4d3c-b04e-3bb1ef0571b2',
  MACHINE_STATUS: 'a87988b9-694c-479c-900e-95dfa6c00a24',
  COMMAND_ACTIVATION: 'bf03260c-7205-4c25-af43-93b1c299d159',
  COMMAND_ACTIVATION_ALT: '0000bf03-260c-4c25-af43-93b1c299d159',
  SESSION_NONCE: '18cda784-4bd3-4370-85bb-bfed91ec86af',
  PULSE_VEND: '0a1934f5-24b8-4f13-9842-37bb167c6aff',
  HARDWARE_INTERLOCK: 'fdd6b4d3-046d-4330-bdec-1fd0c90cb43b',

  // Standard Device Information Characteristics
  SYSTEM_ID: '00002a23-0000-1000-8000-00805f9b34fb',
  FIRMWARE_REV: '00002a26-0000-1000-8000-00805f9b34fb',
  SOFTWARE_REV: '00002a28-0000-1000-8000-00805f9b34fb',
  MANUFACTURER_NAME: '00002a29-0000-1000-8000-00805f9b34fb',
  MODEL_NUMBER: '00002a24-0000-1000-8000-00805f9b34fb',
  SERIAL_NUMBER: '00002a25-0000-1000-8000-00805f9b34fb',
  BATTERY_LEVEL: '00002a19-0000-1000-8000-00805f9b34fb',

  // BlueRadios Modem Characteristics
  MODEM_STATUS: '00001011-d102-11e1-9b23-00025b00a5a5',
  UART_CONFIG: '00001013-d102-11e1-9b23-00025b00a5a5',
  SERIAL_RX: '00001014-d102-11e1-9b23-00025b00a5a5',
  SERIAL_TX: '00001018-d102-11e1-9b23-00025b00a5a5',
} as const;

export const OPTIONAL_BLE_SERVICES: string[] = [
  BLE_UUIDS.APP_SERVICE,
  BLE_UUIDS.DEVICE_INFO_SERVICE,
  BLE_UUIDS.BLUERADIOS_SERIAL_SERVICE,
  BLE_UUIDS.BATTERY_SERVICE,
  BLE_UUIDS.GENERIC_ACCESS_SERVICE,
  BLE_UUIDS.GENERIC_ATTRIBUTE_SERVICE,
  BLE_UUIDS.NORDIC_UART_SERVICE,
];

export const KNOWN_UUID_LABELS: Record<string, string> = {
  [BLE_UUIDS.APP_SERVICE]: 'PayRange Primary Application Service',
  [BLE_UUIDS.DEVICE_INFO_SERVICE]: 'Device Information Service (180A)',
  [BLE_UUIDS.BLUERADIOS_SERIAL_SERVICE]: 'BlueRadios Serial / AT Modem Service',
  [BLE_UUIDS.BATTERY_SERVICE]: 'Battery Service (180F)',
  [BLE_UUIDS.GENERIC_ACCESS_SERVICE]: 'Generic Access (1800)',
  [BLE_UUIDS.GENERIC_ATTRIBUTE_SERVICE]: 'Generic Attribute (1801)',
  [BLE_UUIDS.NORDIC_UART_SERVICE]: 'Nordic UART Service (NUS)',
  [BLE_UUIDS.CAPABILITY_MAP]: 'Machine Capability Vector',
  [BLE_UUIDS.MACHINE_STATUS]: 'Machine Operational Status',
  [BLE_UUIDS.COMMAND_ACTIVATION]: 'Token Exchange / Vend Command Pipe (BF03260C · TLV)',
  [BLE_UUIDS.COMMAND_ACTIVATION_ALT]: 'Token Exchange / Vend Command Pipe (0000BF03 · TLV)',
  [BLE_UUIDS.SESSION_NONCE]: 'Session Challenge Nonce (18CDA784)',
  [BLE_UUIDS.PULSE_VEND]: 'Pulse / Vend Control Register',
  [BLE_UUIDS.HARDWARE_INTERLOCK]: 'Hardware Interlock State',
  [BLE_UUIDS.SYSTEM_ID]: 'System ID (2A23)',
  [BLE_UUIDS.FIRMWARE_REV]: 'Firmware Revision (2A26)',
  [BLE_UUIDS.SOFTWARE_REV]: 'Software Revision (2A28)',
  [BLE_UUIDS.MANUFACTURER_NAME]: 'Manufacturer Name (2A29)',
  [BLE_UUIDS.MODEL_NUMBER]: 'Model Number (2A24)',
  [BLE_UUIDS.SERIAL_NUMBER]: 'Serial Number (2A25)',
  [BLE_UUIDS.BATTERY_LEVEL]: 'Battery Level (2A19)',
  [BLE_UUIDS.MODEM_STATUS]: 'Modem Status Register (1011)',
  [BLE_UUIDS.UART_CONFIG]: 'UART Flow Config (1013)',
  [BLE_UUIDS.SERIAL_RX]: 'Serial RX Stream (1014)',
  [BLE_UUIDS.SERIAL_TX]: 'Serial TX Pipe (1018)',
};

export interface BleEnvironmentInfo {
  platform: 'ios' | 'android' | 'desktop';
  browserLabel: string;
  isIOS: boolean;
  isAndroid: boolean;
  isSafari: boolean;
  isBluefy: boolean;
  isBeacio: boolean;
  hasBeacioNamespace: boolean;
  hasBeacioBackgroundSync: boolean;
  hasRequestLEScan: boolean;
  isSecureContext: boolean;
  isInIframe: boolean;
  hasWebBluetooth: boolean;
  hasGetDevices: boolean;
  adapterAvailable: boolean | null;
}

export interface LiveGattCharacteristic {
  uuid: string;
  serviceUuid: string;
  label: string;
  properties: {
    read: boolean;
    write: boolean;
    writeWithoutResponse: boolean;
    notify: boolean;
    indicate: boolean;
  };
  valueHex: string;
  valueUtf8: string;
  byteLength: number;
  lastUpdatedAt: string | null;
  isNotifying: boolean;
  rawRef: any;
}

export interface LiveGattService {
  uuid: string;
  label: string;
  isPrimary: boolean;
  characteristics: LiveGattCharacteristic[];
}

export interface BleActivityLog {
  id: string;
  timestamp: string;
  type: 'info' | 'scan' | 'connect' | 'read' | 'write' | 'notify' | 'rssi' | 'error' | 'disconnect';
  message: string;
  detail?: string;
}

export interface ScannedBleDevice {
  id: string;
  name: string;
  rawDevice: any;
  connected: boolean;
  rssi: number | null;
  txPower: number | null;
  rssiHistory: number[];
  isWatchingAdvertisements: boolean;
  rssiWatchError: string | null;
  lastSeenAt: string;
  // Decoded hardware metadata once connected/profiled
  macAddress: string | null;
  systemIdHex: string | null;
  serialNumber: string | null;
  modelNumber: string | null;
  manufacturerName: string | null;
  firmwareRevision: string | null;
  softwareRevision: string | null;
  capabilityHex: string | null;
  applianceType: 'washer' | 'dryer' | 'unknown';
  machineStatusHex: string | null;
  sessionNonceHex: string | null;
  interlockHex: string | null;
  hasPayRangeService: boolean;
  discoveredServiceUuids: string[];
}

export function detectBleEnvironmentFrom(
  win: any,
  nav: any
): BleEnvironmentInfo {
  if (!win || !nav) {
    return {
      platform: 'desktop',
      browserLabel: 'Server',
      isIOS: false,
      isAndroid: false,
      isSafari: false,
      isBluefy: false,
      isBeacio: false,
      hasBeacioNamespace: false,
      hasBeacioBackgroundSync: false,
      hasRequestLEScan: false,
      isSecureContext: false,
      isInIframe: false,
      hasWebBluetooth: false,
      hasGetDevices: false,
      adapterAvailable: null,
    };
  }

  const ua = nav.userAgent || '';
  const isIPadOS =
    nav.platform === 'MacIntel' && typeof nav.maxTouchPoints === 'number' && nav.maxTouchPoints > 1;
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || isIPadOS;
  const isAndroid = /Android/i.test(ua);
  const isBluefy = /Bluefy|WebBLE/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|Edg|EdgA|FxiOS|Firefox/i.test(ua) && !isBluefy;
  const platform: 'ios' | 'android' | 'desktop' = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';

  const navBle = nav.bluetooth;
  const beacioObj = nav.beacio || win.beacio || null;
  const hasWebBluetooth = Boolean(navBle && typeof navBle.requestDevice === 'function');
  const hasGetDevices = Boolean(navBle && typeof navBle.getDevices === 'function');
  const hasBeacioNamespace = Boolean(beacioObj);
  const isBeacio =
    hasBeacioNamespace ||
    /beacio/i.test(ua) ||
    (isIOS && isSafari && hasWebBluetooth && !isBluefy);

  const hasBeacioBackgroundSync = Boolean(
    typeof beacioObj?.backgroundSync?.requestBackgroundConnection === 'function' ||
      typeof navBle?.backgroundSync?.requestBackgroundConnection === 'function'
  );
  const hasRequestLEScan = Boolean(
    typeof navBle?.requestLEScan === 'function' || typeof beacioObj?.requestLEScan === 'function'
  );

  let browserLabel = 'Web Browser';
  if (isBeacio) browserLabel = isIOS ? 'Safari + Beacio (iOS)' : 'Safari + Beacio';
  else if (isBluefy) browserLabel = 'Bluefy / WebBLE (iOS)';
  else if (isIOS && /CriOS/i.test(ua)) browserLabel = 'Chrome on iOS';
  else if (isIOS && isSafari) browserLabel = 'Safari on iOS';
  else if (isAndroid && /EdgA/i.test(ua)) browserLabel = 'Edge on Android';
  else if (isAndroid && /Chrome/i.test(ua)) browserLabel = 'Chrome on Android';
  else if (/Edg\//i.test(ua)) browserLabel = 'Microsoft Edge';
  else if (/Chrome/i.test(ua)) browserLabel = 'Google Chrome';
  else if (/Firefox/i.test(ua)) browserLabel = 'Firefox';
  else if (isSafari) browserLabel = 'Safari';

  let isInIframe = false;
  try {
    isInIframe = win.self !== win.top;
  } catch {
    isInIframe = true;
  }

  return {
    platform,
    browserLabel,
    isIOS,
    isAndroid,
    isSafari,
    isBluefy,
    isBeacio,
    hasBeacioNamespace,
    hasBeacioBackgroundSync,
    hasRequestLEScan,
    isSecureContext: Boolean(win.isSecureContext),
    isInIframe,
    hasWebBluetooth,
    hasGetDevices,
    adapterAvailable: null,
  };
}

export function detectBleEnvironment(): BleEnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return detectBleEnvironmentFrom(null, null);
  }
  return detectBleEnvironmentFrom(window, navigator);
}

export function normalizeUuid(uuid: string): string {
  const lower = uuid.toLowerCase().trim();
  if (/^[0-9a-f]{4}$/.test(lower)) {
    return `0000${lower}-0000-1000-8000-00805f9b34fb`;
  }
  return lower;
}

export function getUuidLabel(uuid: string): string {
  const norm = normalizeUuid(uuid);
  return KNOWN_UUID_LABELS[norm] || `Custom GATT (${uuid.slice(0, 8).toUpperCase()})`;
}

export function dataViewToHex(view: DataView | null | undefined): string {
  if (!view || view.byteLength === 0) return '';
  const bytes: string[] = [];
  for (let i = 0; i < view.byteLength; i++) {
    bytes.push(view.getUint8(i).toString(16).padStart(2, '0'));
  }
  return bytes.join('').toUpperCase();
}

export function dataViewToUtf8(view: DataView | null | undefined): string {
  if (!view || view.byteLength === 0) return '';
  try {
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    // Return printable ASCII/UTF-8 only if reasonably printable
    const printable = decoded.replace(/[^\x20-\x7E]/g, '').trim();
    return printable;
  } catch {
    return '';
  }
}

export function hexToUint8Array(hexInput: string): Uint8Array {
  const cleaned = hexInput.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '');
  if (cleaned.length === 0 || cleaned.length % 2 !== 0) {
    throw new Error('Hex payload must contain an even number of valid hexadecimal characters (e.g., 0102A5).');
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return bytes;
}

export function utf8ToUint8Array(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * Decodes IEEE 11073-20601 EUI-64 System ID (2A23) into a MAC address string.
 * Example: 483B00FEFFE8797C -> 48:3B:00:E8:79:7C
 */
export function parseEui64SystemId(hex: string): string | null {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (clean.length === 16) {
    const b0 = clean.slice(0, 2);
    const b1 = clean.slice(2, 4);
    const b2 = clean.slice(4, 6);
    const b5 = clean.slice(10, 12);
    const b6 = clean.slice(12, 14);
    const b7 = clean.slice(14, 16);
    return `${b0}:${b1}:${b2}:${b5}:${b6}:${b7}`;
  }
  if (clean.length === 12) {
    return clean.match(/.{2}/g)?.join(':') || null;
  }
  return null;
}

/**
 * Parses the real 17-byte BluKey Capability Vector (99564A02) into appliance type and normalized cycles.
 */
export function parseBluKeyCapabilityMap(hex: string): {
  applianceType: 'washer' | 'dryer';
  cycles: MachineCycleSetting[];
} {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  const bytePairs = clean.match(/.{2}/g) || [];
  const bytes = bytePairs.map((b) => parseInt(b, 16));

  const machineSubtype = bytes.length >= 2 ? bytes[1] : 0x00;
  const applianceType: 'washer' | 'dryer' = machineSubtype === 0x01 ? 'dryer' : 'washer';

  const cycles: MachineCycleSetting[] = [];
  const seen = new Set<string>();

  for (let i = 2; i + 1 < bytes.length; i += 2) {
    const opcodeNum = (bytes[i] << 8) | bytes[i + 1];
    if (opcodeNum === 0) continue;
    const opcodeHex = `0x${opcodeNum.toString(16).toUpperCase().padStart(4, '0')}`;
    if (seen.has(opcodeHex)) continue;
    seen.add(opcodeHex);

    if (applianceType === 'washer') {
      switch (opcodeNum) {
        case 0x0218:
          cycles.push({
            opcode: opcodeHex,
            name: 'Normal Wash',
            inventoryItem: '11oz Detergent Dispense',
            defaultDurationMinutes: 32,
            waterOrHeat: 'Warm Wash / Cold Rinse',
            description: 'Everyday cottons, linens, and mixed laundry loads.',
          });
          break;
        case 0x001a:
          cycles.push({
            opcode: opcodeHex,
            name: 'Delicate & Wool',
            inventoryItem: '1 L Gentle Water Soak',
            defaultDurationMinutes: 28,
            waterOrHeat: 'Cold Wash / Gentle Agitation',
            description: 'Silks, woolens, activewear, and delicate garments.',
          });
          break;
        case 0x001c:
          cycles.push({
            opcode: opcodeHex,
            name: 'Permanent Press',
            inventoryItem: '11oz Anti-Wrinkle Wash',
            defaultDurationMinutes: 30,
            waterOrHeat: 'Warm Wash / Cool Down',
            description: 'Synthetic blends, dress shirts, and wrinkle-free items.',
          });
          break;
        case 0x001d:
          cycles.push({
            opcode: opcodeHex,
            name: 'Heavy Duty & Bedding',
            inventoryItem: '16oz Deep Clean Load',
            defaultDurationMinutes: 44,
            waterOrHeat: 'Hot Wash / Max Spin',
            description: 'Comforters, jeans, towels, and heavily soiled items.',
          });
          break;
        case 0x001f:
          cycles.push({
            opcode: opcodeHex,
            name: 'Hot Water Sanitize',
            inventoryItem: '1 L Hot Sanitize Wash',
            defaultDurationMinutes: 40,
            waterOrHeat: 'Hot Boost Wash',
            description: 'High-temperature wash for towels and linens.',
          });
          break;
        case 0x0021:
          cycles.push({
            opcode: opcodeHex,
            name: 'Extra High Spin',
            inventoryItem: '8oz Moisture Extract',
            defaultDurationMinutes: 12,
            waterOrHeat: 'High RPM Extraction',
            description: 'Extra spin extraction to reduce drying time.',
          });
          break;
        case 0x0022:
          cycles.push({
            opcode: opcodeHex,
            name: 'Sanitize Extra Rinse',
            inventoryItem: '1 L Fresh Water Flush',
            defaultDurationMinutes: 14,
            waterOrHeat: 'Cold Fresh Rinse',
            description: 'Secondary rinse cycle to purge detergent residue.',
          });
          break;
        default:
          cycles.push({
            opcode: opcodeHex,
            name: `Machine Cycle ${opcodeHex}`,
            inventoryItem: '11oz Standard Load',
            defaultDurationMinutes: 30,
            waterOrHeat: 'Controller Default',
            description: `Hardware-advertised cycle opcode ${opcodeHex}.`,
          });
      }
    } else {
      switch (opcodeNum) {
        case 0x0218:
          cycles.push({
            opcode: opcodeHex,
            name: 'Standard Cotton Dry',
            inventoryItem: '11oz Anti-Static Softener',
            defaultDurationMinutes: 45,
            waterOrHeat: 'High Heat Tumble',
            description: 'Standard cottons, sheets, and daily mixed laundry.',
          });
          break;
        case 0x001a:
          cycles.push({
            opcode: opcodeHex,
            name: 'Delicate Low Heat Dry',
            inventoryItem: '1 L Steam Moisture Refresh',
            defaultDurationMinutes: 35,
            waterOrHeat: 'Gentle Low Heat',
            description: 'Delicates, knitwear, and athletic fabrics.',
          });
          break;
        case 0x001d:
          cycles.push({
            opcode: opcodeHex,
            name: 'Heavy Bulky Towels',
            inventoryItem: '16oz Heavy Tumble',
            defaultDurationMinutes: 55,
            waterOrHeat: 'Maximum Heat',
            description: 'Thick bath towels, fleece, blankets, and denim.',
          });
          break;
        default:
          cycles.push({
            opcode: opcodeHex,
            name: `Dryer Cycle ${opcodeHex}`,
            inventoryItem: '8oz Rapid Fluff',
            defaultDurationMinutes: 25,
            waterOrHeat: 'Medium Heat Tumble',
            description: `Hardware-advertised dryer opcode ${opcodeHex}.`,
          });
      }
    }
  }

  return { applianceType, cycles };
}

/**
 * Discovers all primary GATT services on a connected BluetoothRemoteGATTServer.
 * Includes an individual-UUID fallback for iOS Bluefy / WebBLE stacks where getPrimaryServices()
 * without arguments may omit services unless queried explicitly.
 */
export async function discoverAllGattServices(server: any): Promise<any[]> {
  const serviceMap = new Map<string, any>();

  try {
    const primaryServices = await server.getPrimaryServices();
    if (Array.isArray(primaryServices)) {
      for (const svc of primaryServices) {
        if (svc && svc.uuid) {
          serviceMap.set(normalizeUuid(svc.uuid), svc);
        }
      }
    }
  } catch {
    // Fallback to probing known services individually
  }

  // Explicitly probe known BluKey + standard services in case the browser/OS skipped any
  const probeUuids = [
    BLE_UUIDS.APP_SERVICE,
    BLE_UUIDS.DEVICE_INFO_SERVICE,
    BLE_UUIDS.BLUERADIOS_SERIAL_SERVICE,
    BLE_UUIDS.BATTERY_SERVICE,
    BLE_UUIDS.GENERIC_ACCESS_SERVICE,
  ];

  const probes = await Promise.allSettled(
    probeUuids
      .filter((uuid) => !serviceMap.has(normalizeUuid(uuid)))
      .map((uuid) => server.getPrimaryService(uuid))
  );

  for (const res of probes) {
    if (res.status === 'fulfilled' && res.value && res.value.uuid) {
      serviceMap.set(normalizeUuid(res.value.uuid), res.value);
    }
  }

  return Array.from(serviceMap.values());
}
