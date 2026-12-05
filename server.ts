import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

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

async function generateBluKeyAnalysisWithRetry(
  ai: GoogleGenAI,
  promptText: string
): Promise<{ modelUsed: string; rawText: string }> {
  const attempts: { model: string; delayMs: number }[] = [
    { model: GEMINI_MODEL, delayMs: 0 },
    { model: GEMINI_MODEL, delayMs: 900 },
    { model: FALLBACK_GEMINI_MODEL, delayMs: 400 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: promptText,
        config: {
          systemInstruction: BLUKEY_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.2,
        },
      });
      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty analysis response.');
      }
      return { modelUsed: attempt.model, rawText };
    } catch (err: unknown) {
      lastError = err;
      const { status } = extractFriendlyGeminiError(err);
      if (status !== 503 && status !== 429) {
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
    res.json({
      ok: true,
      model: GEMINI_MODEL,
      geminiConfigured,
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

      const { modelUsed, rawText } = await generateBluKeyAnalysisWithRetry(ai, promptText);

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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BluKey Workbench server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
