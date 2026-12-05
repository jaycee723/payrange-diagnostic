export type BluKeyHardwareModelId = 'blukey_pulse' | 'blukey_plus_mdb';

export interface BluKeyHardwareModelSpec {
  id: BluKeyHardwareModelId;
  name: string;
  category: string;
  interfaceType: string;
  communication: string;
  levelSupport: string;
  useCase: string;
  connectionSummary: string;
}

export interface CommercialIntegrationRow {
  feature: string;
  specification: string;
  detail: string;
}

export interface ParsedTlvField {
  tagHex: string;
  length: number;
  valueHex: string;
  byteOffset: number;
}

export interface TlvParseResult {
  valid: boolean;
  totalBytes: number;
  fields: ParsedTlvField[];
  trailingBytes: number;
  error?: string;
}

export const PAYRANGE_COMMERCIAL_SPECS = {
  api: {
    protocol: 'REST (JSON over HTTPS)',
    baseEndpoint: 'https://api.payrange.com',
    sessionNonceEndpoints: [
      'https://api.payrange.com/operator/v1/sessions',
      'https://api.payrange.com/kiosk/v1/nonce',
    ],
    noncePaths: ['/operator/v1/sessions', '/kiosk/v1/nonce'],
    authentication:
      'Operator API Key or Bearer Token issued via the PayRange Operator Portal (manage.payrange.com). Keep credentials on your server-side operator proxy rather than in client browser code.',
    nonceClarification:
      '18CDA784 appears both as the BluKey GATT challenge nonce characteristic prefix (18CDA784-4BD3-4370-85BB-BFED91EC86AF) and as a sample Nonce/Device ID in example flows. Always request a fresh single-use session nonce for every transaction.',
  },
  tokenFormat: {
    characteristicShort: 'BF03260C',
    captured128BitUuid: 'bf03260c-7205-4c25-af43-93b1c299d159',
    alternate128BitUuid: '0000bf03-260c-4c25-af43-93b1c299d159',
    frameFormat: 'Proprietary TLV (Tag-Length-Value)',
    signatureMethod: 'HMAC-SHA256',
    firmwareUpdateNote:
      'Vending tickets written to BF03260C are verified using HMAC-SHA256 over the TLV payload with a shared symmetric key (AES-CMAC is reserved for internal firmware updates).',
    characteristicAccess:
      'Writable (submit signed TLV vend ticket) and Readable (retrieve session / vend status).',
  },
  hardwareModels: [
    {
      id: 'blukey_pulse',
      name: 'BluKey Pulse',
      category: 'Laundry, Amusement & Car Wash',
      interfaceType: 'Pulse Relay (Dry Contact)',
      communication: 'Dry-contact pulse signals mimicking coin drops',
      levelSupport: 'N/A (Non-serial)',
      useCase: 'Commercial washers & dryers (e.g., Speed Queen), arcade cabinets, older non-MDB appliances',
      connectionSummary:
        'Connects via a pulse harness to the coin mechanism input/output and closes a relay for a configured pulse width to register credit.',
    },
    {
      id: 'blukey_plus_mdb',
      name: 'BluKey Plus / BluKey Select',
      category: 'Commercial Vending Machines',
      interfaceType: 'Multi-Drop Bus (MDB) — NAMA/ICP',
      communication: 'Master-Slave serial MDB commands',
      levelSupport: 'MDB Level 2 & Level 3 (Post-Pay / Always Idle)',
      useCase: 'Standard commercial vending machines (snacks, drinks) equipped with an MDB port',
      connectionSummary:
        'Installs inline on the machine MDB bus between the Vending Machine Controller (VMC) and card/cashless peripheral.',
    },
  ] as BluKeyHardwareModelSpec[],
  summaryTable: [
    {
      feature: 'API Endpoint',
      specification: 'REST via https://api.payrange.com',
      detail: 'Paths: /operator/v1/sessions or /kiosk/v1/nonce (JSON over HTTPS TLSv1.3)',
    },
    {
      feature: 'Characteristic',
      specification: 'BF03260C (BLE GATT)',
      detail: 'bf03260c-7205-4c25-af43-93b1c299d159 (alt: 0000bf03-260c-4c25-af43-93b1c299d159) — Write & Read',
    },
    {
      feature: 'Frame Format',
      specification: 'Proprietary TLV (Tag-Length-Value)',
      detail: 'Extensible binary TLV fields compatible across BluKey firmware generations',
    },
    {
      feature: 'Signature',
      specification: 'HMAC-SHA256',
      detail: 'Shared symmetric key signs TLV vend tickets (AES-CMAC used for firmware updates)',
    },
    {
      feature: 'Vending Machine HW',
      specification: 'MDB Level 2 / 3 (BluKey Plus / Select)',
      detail: 'NAMA/ICP serial Master-Slave bus supporting Post-Pay & Always Idle',
    },
    {
      feature: 'Laundry / Appliance HW',
      specification: 'Pulse Relay (BluKey Pulse)',
      detail: 'Dry-contact relay harness simulating coin-drop pulses (e.g., Speed Queen)',
    },
  ] as CommercialIntegrationRow[],
  sources: [
    'PayRange Support Manuals (BluKey Plus & BluKey Pulse)',
    'BluKey BLE GATT Protocol Analysis',
    'PayRange Domain Transport Security Probe (TLSv1.3 / HSTS)',
  ],
} as const;

export function inferBluKeyHardwareModel(
  applianceType: 'washer' | 'dryer' | 'vending' | 'unknown'
): BluKeyHardwareModelId {
  return applianceType === 'vending' ? 'blukey_plus_mdb' : 'blukey_pulse';
}

export function getHardwareModelLabel(modelId?: BluKeyHardwareModelId): string {
  return modelId === 'blukey_plus_mdb'
    ? 'BluKey Plus / Select (MDB Level 2/3)'
    : 'BluKey Pulse (Pulse Relay — Laundry)';
}

/**
 * Inspects a hex string formatted as single-byte Tag, single-byte Length, N-byte Value (TLV) frames.
 * Used for read-only structural diagnostics of authorized BF03260C vend tickets.
 */
export function parseTlvFrameHex(hexInput: string): TlvParseResult {
  const cleaned = hexInput.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (!cleaned) {
    return { valid: false, totalBytes: 0, fields: [], trailingBytes: 0, error: 'Empty hex input.' };
  }
  if (cleaned.length % 2 !== 0) {
    return {
      valid: false,
      totalBytes: Math.floor(cleaned.length / 2),
      fields: [],
      trailingBytes: 0,
      error: 'Hex input must have an even number of characters.',
    };
  }

  const totalBytes = cleaned.length / 2;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes.push(parseInt(cleaned.slice(i, i + 2), 16));
  }

  const fields: ParsedTlvField[] = [];
  let offset = 0;

  while (offset + 2 <= bytes.length) {
    const tag = bytes[offset];
    const len = bytes[offset + 1];
    if (offset + 2 + len > bytes.length) {
      return {
        valid: false,
        totalBytes,
        fields,
        trailingBytes: bytes.length - offset,
        error: `TLV tag 0x${tag.toString(16).toUpperCase().padStart(2, '0')} declares ${len} byte(s) at offset ${offset}, exceeding frame length (${totalBytes} bytes).`,
      };
    }
    const valueSlice = bytes
      .slice(offset + 2, offset + 2 + len)
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join('');
    fields.push({
      tagHex: `0x${tag.toString(16).toUpperCase().padStart(2, '0')}`,
      length: len,
      valueHex: valueSlice,
      byteOffset: offset,
    });
    offset += 2 + len;
  }

  const trailingBytes = bytes.length - offset;
  if (trailingBytes > 0) {
    return {
      valid: false,
      totalBytes,
      fields,
      trailingBytes,
      error: `${trailingBytes} trailing byte(s) left unparsed at end of TLV frame.`,
    };
  }

  return {
    valid: fields.length > 0,
    totalBytes,
    fields,
    trailingBytes: 0,
  };
}

export interface TlvBuilderField {
  tagHex: string;
  fieldName: string;
  valueHex: string;
  purpose: string;
  requiresServerSignature?: boolean;
}

export interface AssembledTlvField extends TlvBuilderField {
  normalizedTagHex: string;
  lengthBytes: number;
  normalizedValueHex: string;
  segmentHex: string;
}

export interface AssembledTlvFrame {
  valid: boolean;
  frameHex: string;
  totalBytes: number;
  fields: AssembledTlvField[];
  hasUnsignedSignatureSlot: boolean;
  error?: string;
}

function normalizeHexBytes(raw: string): string {
  const cleaned = raw.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (cleaned.length % 2 !== 0) {
    return `0${cleaned}`;
  }
  return cleaned;
}

/**
 * Deterministically encodes an ordered list of TLV fields into a byte-exact PayRange
 * Proprietary TLV hex frame ([1-byte Tag][1-byte Length][N-byte Value]) and verifies round-trip parsing.
 */
export function assembleTlvFrame(inputFields: TlvBuilderField[]): AssembledTlvFrame {
  if (!Array.isArray(inputFields) || inputFields.length === 0) {
    return {
      valid: false,
      frameHex: '',
      totalBytes: 0,
      fields: [],
      hasUnsignedSignatureSlot: false,
      error: 'At least one TLV field is required.',
    };
  }

  const assembled: AssembledTlvField[] = [];
  let hasUnsignedSignatureSlot = false;

  for (const field of inputFields) {
    const tagClean = normalizeHexBytes(field.tagHex || '01').slice(-2).padStart(2, '0');
    const valClean = normalizeHexBytes(field.valueHex || '');
    const byteLen = valClean.length / 2;

    if (byteLen > 255) {
      return {
        valid: false,
        frameHex: '',
        totalBytes: 0,
        fields: [],
        hasUnsignedSignatureSlot: false,
        error: `Field "${field.fieldName}" exceeds single-byte TLV length maximum (255 bytes).`,
      };
    }

    const lenHex = byteLen.toString(16).toUpperCase().padStart(2, '0');
    const segmentHex = `${tagClean}${lenHex}${valClean}`;

    if (field.requiresServerSignature) {
      hasUnsignedSignatureSlot = true;
    }

    assembled.push({
      ...field,
      normalizedTagHex: `0x${tagClean}`,
      lengthBytes: byteLen,
      normalizedValueHex: valClean,
      segmentHex,
    });
  }

  const frameHex = assembled.map((f) => f.segmentHex).join('');
  const verified = parseTlvFrameHex(frameHex);

  return {
    valid: verified.valid,
    frameHex,
    totalBytes: verified.totalBytes,
    fields: assembled,
    hasUnsignedSignatureSlot,
    error: verified.error,
  };
}

