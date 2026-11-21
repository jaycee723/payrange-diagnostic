/**
 * Types for BluKey BLE Protocol & Diagnostic Workbench
 */

export interface GattCharacteristicInfo {
  uuid: string;
  name: string;
  shortName: string;
  properties: ('Read' | 'Write' | 'Notify' | 'Write Without Response')[];
  serviceUuid: string;
  capturedValueHex: string;
  parsedDescription: string;
  byteLength: number;
  writeLimit?: {
    withResponse: number;
    withoutResponse: number;
  };
  details: string;
  securityNotes?: string;
  exampleSwiftAccess?: string;
}

export interface GattServiceInfo {
  uuid: string;
  name: string;
  type: 'Application' | 'Device Information' | 'UART Modem / Hardware';
  description: string;
  characteristics: GattCharacteristicInfo[];
}

export interface LogEventItem {
  id: number;
  stepNumber: number;
  type: 'read' | 'write' | 'discovery' | 'connection' | 'parameter' | 'disconnect';
  timestamp: string;
  deltaPrev: string;
  deltaConnect: string;
  summary: string;
  targetUuid?: string;
  serviceUuid?: string;
  rawBytesHex?: string;
  parsedData?: string;
  byteCount?: number;
  notes?: string;
  isWarning?: boolean;
}

export interface DeviceMetadata {
  localName: string;
  systemId: string;
  macAddress: string;
  firmwareRevision: string;
  softwareRevision: string;
  manufacturerName: string;
  chipsetManufacturer: string;
  chipsetCompanyId: string;
  advertisementManufacturerHex: string;
  rssiSample: number;
  coreBluetoothIdentifier: string;
  connectionWatchdogLimitSec: number;
}
