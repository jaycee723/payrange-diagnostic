import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  assembleTlvFrame,
  type TlvBuilderField,
} from './src/data/payrangeCommercialSpecs.ts';
import {
  normalizeTokenInputToHex,
  parseAndValidateToken168,
  validateCustomOperatorBackendUrl,
  type Token168TelemetrySummary,
} from './src/data/payrangeToken168.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-4-hydrogen';

const ALLOWED_TASKS = new Set([
  'diagnostic_profile',
  'wash_start',
  'dry_start',
  'support_dossier',
]);

interface CharacteristicSummary {
  uuid: string;
  label: string;
  valueHex: string;
  valueUtf8: string;
  properties: string[];
}

interface BluKeyTelemetryInput {
  deviceName?: string;
  serialNumber?: string | null;
  modelNumber?: string | null;
  macAddress?: string | null;
  systemIdHex?: string | null;
  manufacturerName?: string | null;
  firmwareRevision?: string | null;
  softwareRevision?: string | null;
  applianceType?: string;
  hardwareModel?: string;
  capabilityHex?: string | null;
  machineStatusHex?: string | null;
  sessionNonceHex?: string | null;
  interlockHex?: string | null;
  rssi?: number | null;
  hasPayRangeService?: boolean;
  discoveredServiceUuids?: string[];
  characteristicsSummary?: CharacteristicSummary[];
  source?: string;
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeTelemetry(raw: unknown): BluKeyTelemetryInput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const services = Array.isArray(obj.discoveredServiceUuids)
    ? obj.discoveredServiceUuids
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().slice(0, 64))
        .slice(0, 32)
    : [];

  const chars = Array.isArray(obj.characteristicsSummary)
    ? obj.characteristicsSummary
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 40)
        .map((c) => ({
          uuid: clampString(c.uuid, 64),
          label: clampString(c.label, 80),
          valueHex: clampString(c.valueHex, 256),
          valueUtf8: clampString(c.valueUtf8, 128),
          properties: Array.isArray(c.properties)
            ? c.properties
                .filter((p): p is string => typeof p === 'string')
                .map((p) => p.slice(0, 24))
                .slice(0, 6)
            : [],
        }))
    : [];

  return {
    deviceName: clampString(obj.deviceName, 100) || 'PayRange BluKey Peripheral',
    serialNumber: clampString(obj.serialNumber, 80) || null,
    modelNumber: clampString(obj.modelNumber, 80) || null,
    macAddress: clampString(obj.macAddress, 48) || null,
    systemIdHex: clampString(obj.systemIdHex, 48) || null,
    manufacturerName: clampString(obj.manufacturerName, 80) || null,
    firmwareRevision: clampString(obj.firmwareRevision, 64) || null,
    softwareRevision: clampString(obj.softwareRevision, 64) || null,
    applianceType: clampString(obj.applianceType, 24) || 'unknown',
    hardwareModel: clampString(obj.hardwareModel, 32) || 'blukey_pulse',
    capabilityHex: clampString(obj.capabilityHex, 256) || null,
    machineStatusHex: clampString(obj.machineStatusHex, 64) || null,
    sessionNonceHex: clampString(obj.sessionNonceHex, 128) || null,
    interlockHex: clampString(obj.interlockHex, 64) || null,
    rssi: typeof obj.rssi === 'number' && Number.isFinite(obj.rssi) ? obj.rssi : null,
    hasPayRangeService: Boolean(obj.hasPayRangeService),
    discoveredServiceUuids: services,
    characteristicsSummary: chars,
    source: clampString(obj.source, 32) || 'live_ble',
  };
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

const BLUKEY_SYSTEM_INSTRUCTION = `You are a PayRange BluKey BLE protocol analyst and authorized operator-integration engineer.

VERIFIED PAYRANGE COMMERCIAL PROTOCOL SPECIFICATIONS:
- API Protocol & Gateway: REST (JSON over HTTPS TLSv1.3) at https://api.payrange.com (paths such as /operator/v1/sessions or /kiosk/v1/nonce), authenticated via an Operator API Key or Bearer Token issued from the PayRange Operator Portal (manage.payrange.com).
- Session Nonce (18CDA784): Always request a fresh single-use session nonce per transaction (reading GATT characteristic 18CDA784-4BD3-4370-85BB-BFED91EC86AF and/or coordinating via the REST session endpoint). Note that 18CDA784 also appears as a sample nonce/device identifier in example flows and must never be hardcoded.
- Token Exchange Characteristic (BF03260C): GATT characteristic bf03260c-7205-4c25-af43-93b1c299d159 (alternate 128-bit representation 0000bf03-260c-4c25-af43-93b1c299d159) is writable (submit signed vend ticket) and readable (retrieve status).
- Token Frame & Signature: Proprietary TLV (Tag-Length-Value) frame signed with HMAC-SHA256 using a shared symmetric key (AES-CMAC is reserved for internal firmware updates).
- Hardware Model Mapping:
  * BluKey Pulse (Laundry, Amusement, Car Wash — e.g., Speed Queen washers/dryers): Dry-contact Pulse Relay harness simulating coin-drop pulses (non-serial).
  * BluKey Plus / BluKey Select (Commercial Vending Machines): NAMA/ICP Multi-Drop Bus (MDB) Master-Slave serial interface supporting MDB Level 2 & Level 3 (Post-Pay / Always Idle).

Your job is to inspect real Bluetooth Low Energy (BLE) GATT telemetry captured from a PayRange BluKey peripheral (BlueRadios nBlue SoC exposing primary application service DA2B84F1-6279-48DE-BDC0-AFBEA0226079 and Device Information Service 180A), and produce:
1. A clear, accurate hardware & capability decode (System ID 2A23 -> MAC, Serial Number 2A25, Model 2A24, Firmware 2A26, Software 2A28, BluKey Pulse vs BluKey Plus MDB hardware classification, Capability Vector 99564A02 opcodes, Machine Status A87988B9, Interlock FDD6B4D3, Session Nonce 18CDA784).
2. A practical health, RF proximity (RSSI), and readiness assessment.
3. A software-defined, authorized PayRange BLE handshake & GATT write specification tailored to the user's requested task (such as Wash Start or Dry Start):
   - Step 1: Connect and verify readiness (A87988B9 == 0x01) and interlock (FDD6B4D3) within the 10.56s watchdog window.
   - Step 2: Obtain a fresh single-use session nonce (18CDA784 characteristic / REST session endpoint).
   - Step 3: Submit device identifiers (Serial Number, System ID/MAC), session nonce, hardware model (BluKey Pulse vs Plus MDB), and selected cycle opcode over HTTPS TLSv1.3 REST to https://api.payrange.com (/operator/v1/sessions or /kiosk/v1/nonce) via an authorized server-side operator backend holding the Bearer/API Key.
   - Step 4: Write the returned HMAC-SHA256 signed Proprietary TLV vend ticket to characteristic BF03260C (writeWithResponse) within the 10.56s session window and read BF03260C / monitor A87988B9 status transition.
4. A complete, copy-ready PayRange Operator/Partner Support dossier email addressed to support@payrange.com that includes every captured hardware identifier (explicitly listing any missing identifier like Serial Number if the dongle did not expose GATT 2A25 so the operator can read it off the physical BluKey label).

STRICT BOUNDARIES:
- Focus 100% on PayRange and BluKey software-defined integration ONLY. Never recommend third-party hardware (such as ESP32, nRF52840, OBD adapters, or aftermarket pulse relays).
- NEVER fabricate fake HMAC-SHA256 signatures, never invent unverified TLV activation byte sequences, and never suggest bypassing PayRange authentication or payment controls. Always make clear that live signed TLV vend tickets for BF03260C must be minted by PayRange's authorized operator/partner backend.
- Be concise, concrete, and directly grounded in the telemetry values provided.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: '2-3 sentence executive summary of what this BluKey device is and its current state.',
    },
    decodedHardwareProfile: {
      type: Type.OBJECT,
      properties: {
        deviceIdentity: { type: Type.STRING },
        serialStatus: { type: Type.STRING },
        firmwareAssessment: { type: Type.STRING },
        capabilityDecode: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        detectedGattHighlights: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'deviceIdentity',
        'serialStatus',
        'firmwareAssessment',
        'capabilityDecode',
        'detectedGattHighlights',
      ],
    },
    healthAndInterlockAssessment: {
      type: Type.OBJECT,
      properties: {
        readinessStatus: { type: Type.STRING },
        rfSignalGuidance: { type: Type.STRING },
        watchdogRiskNotes: { type: Type.STRING },
        recommendedNextChecks: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'readinessStatus',
        'rfSignalGuidance',
        'watchdogRiskNotes',
        'recommendedNextChecks',
      ],
    },
    authorizedCommandPlan: {
      type: Type.OBJECT,
      properties: {
        targetTaskLabel: { type: Type.STRING },
        targetWriteCharacteristic: { type: Type.STRING },
        nonceCharacteristic: { type: Type.STRING },
        watchdogWindowSeconds: { type: Type.NUMBER },
        operatorApiRequestTemplateJson: {
          type: Type.STRING,
          description: 'Valid JSON string showing the exact HTTPS TLSv1.3 payload to send to an authorized PayRange Operator/Partner signing endpoint.',
        },
        stepByStepHandshake: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        authorizationNote: { type: Type.STRING },
      },
      required: [
        'targetTaskLabel',
        'targetWriteCharacteristic',
        'nonceCharacteristic',
        'watchdogWindowSeconds',
        'operatorApiRequestTemplateJson',
        'stepByStepHandshake',
        'authorizationNote',
      ],
    },
    payRangeSupportDossier: {
      type: Type.OBJECT,
      properties: {
        emailRecipient: { type: Type.STRING },
        emailSubject: { type: Type.STRING },
        emailBody: { type: Type.STRING },
        capturedIdentifiersChecklist: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              field: { type: Type.STRING },
              value: { type: Type.STRING },
              status: { type: Type.STRING },
            },
            required: ['field', 'value', 'status'],
          },
        },
      },
      required: [
        'emailRecipient',
        'emailSubject',
        'emailBody',
        'capturedIdentifiersChecklist',
      ],
    },
  },
  required: [
    'summary',
    'decodedHardwareProfile',
    'healthAndInterlockAssessment',
    'authorizedCommandPlan',
    'payRangeSupportDossier',
  ],
};

const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

function extractFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string };
  let status =
    typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
      ? errorObj.status
      : 500;
  let rawMessage = errorObj?.message || 'Failed to analyze BluKey telemetry with Gemini.';

  // Unwrap nested JSON error payloads returned by the SDK
  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { code?: number; message?: string };
      };
      if (typeof parsed?.error?.code === 'number') {
        status = parsed.error.code;
      }
      if (parsed?.error?.message) {
        rawMessage = parsed.error.message;
      }
    } catch {
      // Keep original message
    }
  }

  if (status === 429) {
    return { status, message: 'Gemini rate limit reached. Wait a few seconds and try again.' };
  }
  if (status === 503) {
    return {
      status,
      message: 'Gemini is temporarily busy due to high demand. Please retry in a few seconds.',
    };
  }
  if (status === 401 || status === 403) {
    return {
      status,
      message: 'Gemini API authentication failed on the server. Verify GEMINI_API_KEY in Secrets.',
    };
  }
  return { status, message: rawMessage };
}

const ALLOWED_DEVICE_INTEL_COMMANDS = new Set([
  'wash_start',
  'dry_start',
  'status_query',
  'session_handshake',
]);

const DEVICE_INTELLIGENCE_SYSTEM_INSTRUCTION = `You are a PayRange BluKey Device Intelligence & BLE GATT Protocol Engineer.

You receive LIVE Bluetooth Low Energy (BLE) GATT service and characteristic tables captured from a PayRange BluKey peripheral (BlueRadios nBlue SoC exposing DA2B84F1-6279-48DE-BDC0-AFBEA0226079, Device Info 180A, and BlueRadios 00001016).

VERIFIED PAYRANGE COMMERCIAL SPECIFICATIONS:
- API Gateway: REST (JSON over HTTPS TLSv1.3) at https://api.payrange.com (/operator/v1/sessions or /kiosk/v1/nonce), authenticated server-side with Operator API Key or Bearer Token from manage.payrange.com.
- Token Exchange Characteristic (BF03260C): bf03260c-7205-4c25-af43-93b1c299d159 (alternate 128-bit UUID 0000bf03-260c-4c25-af43-93b1c299d159) — Writable (send signed TLV vend ticket) & Readable (status).
- Session Nonce Characteristic (18CDA784): 18cda784-4bd3-4370-85bb-bfed91ec86af — fresh single-use challenge nonce per session.
- Frame Format & Signature: Proprietary TLV (1-byte Tag, 1-byte Length, N-byte Value) signed with HMAC-SHA256 using a shared symmetric key (AES-CMAC is reserved for internal firmware updates).
- Hardware Interfaces:
  * BluKey Pulse (Commercial Laundry e.g. Speed Queen, Amusement, Car Wash): Dry-contact Pulse Relay harness.
  * BluKey Plus / BluKey Select (Commercial Vending): NAMA/ICP Multi-Drop Bus (MDB) Level 2 & Level 3 serial interface.

YOUR TASK:
1. Analyze the live GATT service/characteristic signature: classify the hardware (BluKey Pulse vs BluKey Plus/Select MDB), decode discovered capability opcodes (99564A02), verify presence of DA2B84F1 / BF03260C / 18CDA784 / A87988B9 / FDD6B4D3 / 2A23 / 2A25 / 2A26, and surface any GATT anomalies or missing identifiers.
2. Construct a tailored, well-structured PayRange Proprietary TLV command payload blueprint for the requested command (wash_start, dry_start, status_query, or session_handshake):
   - Output 4 to 6 clean ordered tlvFields where each tagHex is a 2-digit hex byte (e.g. "01", "02", "03", "04", "FE") and valueHex is valid even-length uppercase hexadecimal bytes grounded in the device's real captured values (protocol version, hardware mode flag, cycle opcode, session nonce or 8-byte placeholder if not yet read).
   - Always conclude tlvFields with a dedicated 32-byte server-signing placeholder slot (tagHex "FE", valueHex of 64 zero characters representing 32 zero bytes, requiresServerSignature: true) reserved for authorized server-side HMAC-SHA256 signing via https://api.payrange.com/operator/v1/sessions prior to BLE write on BF03260C.
   - Set watchdogLimitSeconds to 10.56 (BluKey's verified BLE supervision watchdog timeout window) and writeMode to "writeWithResponse".
   - Provide a clean, valid JSON string in operatorRestSigningBodyJson showing the REST request body to submit to the authorized PayRange Operator API.
   - Stay 100% focused on authorized PayRange & BluKey software-defined integration only (no third-party hardware).`;

const DEVICE_INTELLIGENCE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    deviceSignatureAnalysis: {
      type: Type.OBJECT,
      properties: {
        fingerprintSummary: { type: Type.STRING },
        hardwareClassification: { type: Type.STRING },
        chipsetAndFirmwareAssessment: { type: Type.STRING },
        signatureConfidence: { type: Type.STRING },
        capabilityOpcodesDecoded: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        gattAnomalyFlags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'fingerprintSummary',
        'hardwareClassification',
        'chipsetAndFirmwareAssessment',
        'signatureConfidence',
        'capabilityOpcodesDecoded',
        'gattAnomalyFlags',
      ],
    },
    tlvCommandPayload: {
      type: Type.OBJECT,
      properties: {
        commandIntentLabel: { type: Type.STRING },
        targetCharacteristicUuid: { type: Type.STRING },
        writeMode: { type: Type.STRING },
        watchdogLimitSeconds: { type: Type.NUMBER },
        tlvFields: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              tagHex: { type: Type.STRING },
              fieldName: { type: Type.STRING },
              valueHex: { type: Type.STRING },
              purpose: { type: Type.STRING },
              requiresServerSignature: { type: Type.BOOLEAN },
            },
            required: ['tagHex', 'fieldName', 'valueHex', 'purpose', 'requiresServerSignature'],
          },
        },
        signingWorkflowNote: { type: Type.STRING },
        operatorRestSigningBodyJson: { type: Type.STRING },
      },
      required: [
        'commandIntentLabel',
        'targetCharacteristicUuid',
        'writeMode',
        'watchdogLimitSeconds',
        'tlvFields',
        'signingWorkflowNote',
        'operatorRestSigningBodyJson',
      ],
    },
  },
  required: ['deviceSignatureAnalysis', 'tlvCommandPayload'],
};

interface SanitizedGattServiceInput {
  uuid: string;
  label: string;
  isPrimary: boolean;
  characteristics: {
    uuid: string;
    label: string;
    properties: string[];
    valueHex: string;
    valueUtf8: string;
    byteLength: number;
  }[];
}

function sanitizeGattServices(raw: unknown): SanitizedGattServiceInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .slice(0, 24)
    .map((svc) => ({
      uuid: clampString(svc.uuid, 64),
      label: clampString(svc.label, 100),
      isPrimary: Boolean(svc.isPrimary ?? true),
      characteristics: Array.isArray(svc.characteristics)
        ? svc.characteristics
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
            .slice(0, 32)
            .map((ch) => ({
              uuid: clampString(ch.uuid, 64),
              label: clampString(ch.label, 100),
              properties: Array.isArray(ch.properties)
                ? ch.properties
                    .filter((p): p is string => typeof p === 'string')
                    .map((p) => p.slice(0, 24))
                    .slice(0, 6)
                : [],
              valueHex: clampString(ch.valueHex, 256),
              valueUtf8: clampString(ch.valueUtf8, 128),
              byteLength:
                typeof ch.byteLength === 'number' && Number.isFinite(ch.byteLength)
                  ? Math.max(0, Math.min(1024, Math.floor(ch.byteLength)))
                  : 0,
            }))
        : [],
    }));
}

async function generateStructuredGeminiJsonWithRetry(
  ai: GoogleGenAI,
  promptText: string,
  systemInstruction: string,
  responseSchema: Record<string, unknown>
): Promise<{ modelUsed: string; rawText: string }> {
  const attempts: { model: string; delayMs: number }[] = [
    { model: GEMINI_MODEL, delayMs: 0 },
    { model: GEMINI_MODEL, delayMs: 800 },
    { model: FALLBACK_GEMINI_MODEL, delayMs: 400 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const config: Record<string, unknown> = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
      };
      if (attempt.model === GEMINI_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: promptText,
        config,
      });
      const rawText = response.text?.trim();
      if (!rawText) {
        const finishReason = response.candidates?.[0]?.finishReason ?? 'UNKNOWN';
        const blockReason = response.promptFeedback?.blockReason ?? 'NONE';
        console.warn(
          `[Gemini Empty Response] model=${attempt.model} finishReason=${finishReason} blockReason=${blockReason}`
        );
        const emptyErr = new Error(
          `Gemini returned an empty analysis response (finishReason: ${finishReason}).`
        ) as Error & { retryable?: boolean };
        emptyErr.retryable = true;
        throw emptyErr;
      }
      return { modelUsed: attempt.model, rawText };
    } catch (err: unknown) {
      lastError = err;
      const isRetryableEmpty = Boolean((err as { retryable?: boolean })?.retryable);
      const { status } = extractFriendlyGeminiError(err);
      if (!isRetryableEmpty && status !== 503 && status !== 429) {
        throw err;
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    const operatorKey = process.env.PAYRANGE_OPERATOR_API_KEY?.trim();
    const payrangeOperatorConfigured = Boolean(operatorKey);
    res.json({
      ok: true,
      model: GEMINI_MODEL,
      geminiConfigured,
      payrangeOperatorConfigured,
    });
  });

  app.post('/api/gemini/analyze-blukey', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }

      const requestedTask = clampString(body.requestedTask, 40) || 'diagnostic_profile';
      if (!ALLOWED_TASKS.has(requestedTask)) {
        res.status(400).json({
          error: 'Unsupported task. Use diagnostic_profile, wash_start, dry_start, or support_dossier.',
        });
        return;
      }

      const telemetry = sanitizeTelemetry(body.deviceTelemetry);
      if (!telemetry) {
        res.status(400).json({ error: 'Missing or invalid deviceTelemetry object.' });
        return;
      }

      const cycleName = clampString(body.cycleName, 80);
      const cycleOpcode = clampString(body.cycleOpcode, 24);
      const operatorNotes = clampString(body.operatorNotes, 1000);

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in AI Studio Secrets to enable live Gemini BluKey analysis.',
        });
        return;
      }

      const promptPayload = {
        requestedTask,
        selectedCycle: {
          name: cycleName || (requestedTask === 'dry_start' ? 'Standard Cotton Dry' : 'Normal Wash'),
          opcode: cycleOpcode || '0x0218',
        },
        operatorGoalOrNotes: operatorNotes || 'Decode BluKey telemetry, prepare authorized handshake specification, and compile PayRange Support dossier.',
        capturedBluKeyTelemetry: telemetry,
        payRangeTransportPosture: {
          host: 'payrange.com',
          apiGateway: 'https://api.payrange.com',
          apiProtocol: 'REST (JSON over HTTPS)',
          sessionNoncePaths: ['/operator/v1/sessions', '/kiosk/v1/nonce'],
          tokenCharacteristic: 'BF03260C (bf03260c-7205-4c25-af43-93b1c299d159 / 0000bf03-260c-4c25-af43-93b1c299d159)',
          tokenFrameFormat: 'Proprietary TLV',
          tokenSignature: 'HMAC-SHA256',
          httpsRequired: true,
          tlsVersion: 'TLSv1.3',
          hstsMaxAge: 31536000,
        },
      };

      const promptText = `Analyze this PayRange BluKey BLE telemetry and return the structured JSON decode, software-defined authorized handshake specification, and PayRange Support dossier:\n\n${JSON.stringify(
        promptPayload,
        null,
        2
      )}`;

      const { modelUsed, rawText } = await generateStructuredGeminiJsonWithRetry(
        ai,
        promptText,
        BLUKEY_SYSTEM_INSTRUCTION,
        RESPONSE_SCHEMA
      );

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Gemini returned non-JSON output. Please retry the analysis.' });
        return;
      }

      res.json({
        model: modelUsed,
        generatedAt: new Date().toISOString(),
        analysis: parsed,
      });
    } catch (err: unknown) {
      const { status, message } = extractFriendlyGeminiError(err);
      console.error('[Gemini BluKey API Error]', message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/device-intelligence', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }

      const targetCommand = clampString(body.targetCommand, 40) || 'wash_start';
      if (!ALLOWED_DEVICE_INTEL_COMMANDS.has(targetCommand)) {
        res.status(400).json({
          error:
            'Unsupported targetCommand. Use wash_start, dry_start, status_query, or session_handshake.',
        });
        return;
      }

      const gattServices = sanitizeGattServices(body.gattServices);
      const deviceMetadata = sanitizeTelemetry(body.deviceMetadata);
      if (!deviceMetadata && gattServices.length === 0) {
        res.status(400).json({
          error: 'Provide live GATT services or device metadata to run Device Intelligence.',
        });
        return;
      }

      const cycleOpcode = clampString(body.cycleOpcode, 24) || '0x0218';
      const customIntent = clampString(body.customIntent, 400);

      let token168Summary: Token168TelemetrySummary | undefined;
      if (body.token168Summary && typeof body.token168Summary === 'object' && !Array.isArray(body.token168Summary)) {
        const t = body.token168Summary as Record<string, unknown>;
        token168Summary = {
          byteLength: typeof t.byteLength === 'number' && Number.isFinite(t.byteLength) ? Math.max(0, Math.min(2048, Math.floor(t.byteLength))) : 0,
          isExact168Bytes: Boolean(t.isExact168Bytes),
          hasValidDelimiter: Boolean(t.hasValidDelimiter),
          balanceFlagHex: clampString(t.balanceFlagHex, 8) || 'NONE',
          hardwareGeneration: t.hardwareGeneration === 'gen1' ? 'gen1' : 'gen2',
          parsedTimestampIso: clampString(t.parsedTimestampIso, 40) || null,
          timestampAgeHours: typeof t.timestampAgeHours === 'number' && Number.isFinite(t.timestampAgeHours) ? t.timestampAgeHours : null,
          maxAgeHours: t.maxAgeHours === 48 ? 48 : 24,
          fingerprintMatched: typeof t.fingerprintMatched === 'boolean' ? t.fingerprintMatched : null,
          hasNonZeroCryptoBlob: Boolean(t.hasNonZeroCryptoBlob),
          overallStatus:
            t.overallStatus === 'clear' || t.overallStatus === 'warning' || t.overallStatus === 'violation'
              ? t.overallStatus
              : 'warning',
          violationCount: typeof t.violationCount === 'number' && Number.isFinite(t.violationCount) ? Math.max(0, Math.min(20, Math.floor(t.violationCount))) : 0,
          warningCount: typeof t.warningCount === 'number' && Number.isFinite(t.warningCount) ? Math.max(0, Math.min(20, Math.floor(t.warningCount))) : 0,
        };
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Server GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in AI Studio Secrets to enable Gemini Device Intelligence.',
        });
        return;
      }

      const promptInput = {
        targetCommand,
        requestedCycleOpcode: cycleOpcode,
        customIntent: customIntent || 'Analyze live BluKey GATT signature and build a PayRange Proprietary TLV command blueprint.',
        deviceMetadata: deviceMetadata || {},
        discoveredGattServices: gattServices,
        ...(token168Summary ? { active168ByteFrameTelemetry: token168Summary } : {}),
      };

      const promptText = `Inspect this live PayRange BluKey GATT service/characteristic profile, analyze the device signature, and generate a tailored PayRange Proprietary TLV command payload blueprint (with an unsigned 32-byte HMAC-SHA256 signature slot for authorized server signing).${
        token168Summary
          ? ' Also correlate the attached non-sensitive 168-byte BF03260C structural frame telemetry (delimiter A5A5A5A5, Gen2/Gen1 balance flag, replay window, and fingerprint status) in your anomaly flags and summary.'
          : ''
      }\n\n${JSON.stringify(
        promptInput,
        null,
        2
      )}`;

      const { modelUsed, rawText } = await generateStructuredGeminiJsonWithRetry(
        ai,
        promptText,
        DEVICE_INTELLIGENCE_SYSTEM_INSTRUCTION,
        DEVICE_INTELLIGENCE_SCHEMA
      );

      let parsed: {
        deviceSignatureAnalysis?: Record<string, unknown>;
        tlvCommandPayload?: {
          tlvFields?: TlvBuilderField[];
          [key: string]: unknown;
        };
      };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: 'Gemini returned non-JSON output for Device Intelligence. Please retry.',
        });
        return;
      }

      const rawFields = Array.isArray(parsed?.tlvCommandPayload?.tlvFields)
        ? parsed.tlvCommandPayload!.tlvFields!
        : [];
      const assembledFrame = assembleTlvFrame(rawFields);

      res.json({
        model: modelUsed,
        generatedAt: new Date().toISOString(),
        intelligence: parsed,
        assembledFrame,
      });
    } catch (err: unknown) {
      const { status, message } = extractFriendlyGeminiError(err);
      console.error('[Gemini Device Intelligence Error]', message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/payrange/sessions', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }

      const mode = body.mode === 'custom_backend' ? 'custom_backend' : 'operator_proxy';
      const deviceId = clampString(body.deviceId, 96);
      const machineId = clampString(body.machineId, 96) || deviceId;
      const systemIdHex = clampString(body.systemIdHex, 48);
      const serialNumber = clampString(body.serialNumber, 64);
      const cycleOpcode = clampString(body.cycleOpcode, 24) || '0x0218';
      const cycleName = clampString(body.cycleName, 80);
      const sessionNonceHex = clampString(body.sessionNonceHex, 128);
      const hardwareModel = clampString(body.hardwareModel, 32) || 'blukey_pulse';

      if (!deviceId && !systemIdHex && !serialNumber) {
        res.status(400).json({
          error: 'Provide a BluKey deviceId, systemIdHex, or serialNumber to request an authorized session token.',
        });
        return;
      }

      let targetUrl = '';
      const outboundHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'BluKey-Enterprise-Dispatch/1.0',
      };

      if (mode === 'operator_proxy') {
        const operatorApiKey = process.env.PAYRANGE_OPERATOR_API_KEY?.trim();
        if (!operatorApiKey) {
          res.status(503).json({
            error:
              'PAYRANGE_OPERATOR_API_KEY is not configured on the server. Add your PayRange Operator Portal API Key in Settings → Secrets, or switch to Custom HTTPS Backend / Manual Hex Entry.',
          });
          return;
        }
        const envEndpoint =
          process.env.PAYRANGE_OPERATOR_API_URL?.trim() ||
          'https://api.payrange.com/operator/v1/sessions';
        const urlCheck = validateCustomOperatorBackendUrl(envEndpoint);
        if (!urlCheck.valid || !urlCheck.normalizedUrl) {
          res.status(500).json({
            error: `Server PAYRANGE_OPERATOR_API_URL is invalid: ${urlCheck.error}`,
          });
          return;
        }
        targetUrl = urlCheck.normalizedUrl;
        outboundHeaders.Authorization = `Bearer ${operatorApiKey}`;
        outboundHeaders['X-API-Key'] = operatorApiKey;
      } else {
        const customUrlRaw = clampString(body.customEndpointUrl ?? body.customBackendUrl, 512);
        const urlCheck = validateCustomOperatorBackendUrl(customUrlRaw);
        if (!urlCheck.valid || !urlCheck.normalizedUrl) {
          res.status(400).json({
            error: urlCheck.error || 'Custom external Operator backend URL failed HTTPS security validation.',
          });
          return;
        }
        targetUrl = urlCheck.normalizedUrl;
      }

      const upstreamPayload = {
        deviceId: deviceId || systemIdHex || serialNumber,
        machineId: machineId || deviceId || systemIdHex,
        systemIdHex: systemIdHex || undefined,
        serialNumber: serialNumber || undefined,
        hardwareModel,
        cycleOpcode,
        cycleName: cycleName || undefined,
        sessionNonceHex: sessionNonceHex || undefined,
        characteristicUuid: 'bf03260c-7205-4c25-af43-93b1c299d159',
        tokenFormat: '168-byte',
      };

      let upstreamRes: Response;
      try {
        upstreamRes = await fetch(targetUrl, {
          method: 'POST',
          headers: outboundHeaders,
          body: JSON.stringify(upstreamPayload),
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
        });
      } catch (fetchErr: unknown) {
        const errMsg =
          fetchErr instanceof Error ? fetchErr.message : 'Unable to reach upstream Operator API.';
        res.status(502).json({
          error: `Upstream Operator API request failed (${new URL(targetUrl).host}): ${errMsg}`,
        });
        return;
      }

      const rawText = await upstreamRes.text();
      if (!upstreamRes.ok) {
        let upstreamDetail = rawText.slice(0, 240);
        try {
          const parsedErr = JSON.parse(rawText) as { error?: string; message?: string };
          upstreamDetail = parsedErr.error || parsedErr.message || upstreamDetail;
        } catch {
          // Keep raw snippet
        }
        res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
          error: `Operator API rejected session request (HTTP ${upstreamRes.status}): ${upstreamDetail || 'Unauthorized or invalid device.'}`,
        });
        return;
      }

      let upstreamJson: Record<string, unknown>;
      try {
        upstreamJson = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        res.status(502).json({
          error: 'Operator API returned a non-JSON response.',
        });
        return;
      }

      const tokenCandidate =
        clampString(upstreamJson.sessionToken, 2048) ||
        clampString(upstreamJson.token, 2048) ||
        clampString(upstreamJson.signedTokenHex, 2048) ||
        clampString(upstreamJson.vendToken, 2048) ||
        clampString(upstreamJson.payloadHex, 2048);

      if (!tokenCandidate) {
        res.status(502).json({
          error:
            'Operator API responded HTTP 200 but did not include a sessionToken, token, signedTokenHex, or payloadHex field.',
        });
        return;
      }

      const normalized = normalizeTokenInputToHex(tokenCandidate);
      const parsed168 = parseAndValidateToken168(tokenCandidate, {
        expectedFingerprintHex: systemIdHex || null,
      });

      res.json({
        ok: true,
        mode,
        endpointHost: new URL(targetUrl).host,
        fetchedAt: new Date().toISOString(),
        tokenRaw: tokenCandidate,
        normalizedHex: normalized.hex,
        inputFormat: normalized.inputFormat,
        byteLength: parsed168.byteLength,
        isExact168Bytes: parsed168.isExact168Bytes,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected server proxy error.';
      console.error('[PayRange Session Proxy Error]', msg);
      res.status(500).json({ error: msg });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BluKey Workbench server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
