import React, { useMemo, useState } from 'react';
import {
  Brain,
  Sparkles,
  BluetoothConnected,
  Database,
  RefreshCw,
  Copy,
  Check,
  Download,
  ShieldCheck,
  AlertTriangle,
  Cpu,
  Layers,
  Lock,
  Terminal,
  CheckCircle2,
  Server,
  Globe,
  Send,
} from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';
import { BLE_UUIDS } from '../services/webBluetoothService';
import { BLUKEY_GATT_SERVICES } from '../data/blukeyGattDatabase';
import {
  AssembledTlvFrame,
  TlvBuilderField,
} from '../data/payrangeCommercialSpecs';
import {
  buildReferenceBluKeySnapshot,
  buildTelemetrySnapshotFromDevice,
} from '../utils/blukeySupportDossier';
import {
  buildToken168TelemetrySummary,
  type ParsedToken168Result,
  type TokenHardwareGeneration,
  type TokenReplayWindowHours,
} from '../data/payrangeToken168';
import { Token168Inspector } from './Token168Inspector';

type DeviceIntelCommand = 'wash_start' | 'dry_start' | 'status_query' | 'session_handshake';
type ProvisioningMode = 'operator_proxy' | 'custom_backend';

interface DeviceIntelligenceModuleProps {
  tokenInput?: string;
  onTokenInputChange?: (val: string) => void;
  maxAgeHours?: TokenReplayWindowHours;
  onMaxAgeHoursChange?: (hrs: TokenReplayWindowHours) => void;
  hardwareGeneration?: TokenHardwareGeneration;
  onHardwareGenerationChange?: (gen: TokenHardwareGeneration) => void;
  expectedFingerprintHex?: string;
  onExpectedFingerprintHexChange?: (fp: string) => void;
  onRunUnifiedDiagnostic?: () => void;
}

interface DeviceIntelligencePayload {
  deviceSignatureAnalysis: {
    fingerprintSummary: string;
    hardwareClassification: string;
    chipsetAndFirmwareAssessment: string;
    signatureConfidence: string;
    capabilityOpcodesDecoded: string[];
    gattAnomalyFlags: string[];
  };
  tlvCommandPayload: {
    commandIntentLabel: string;
    targetCharacteristicUuid: string;
    writeMode: string;
    watchdogLimitSeconds: number;
    tlvFields: TlvBuilderField[];
    signingWorkflowNote: string;
    operatorRestSigningBodyJson: string;
  };
}

interface GattServiceWireSummary {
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

const CYCLE_OPCODE_PRESETS = [
  { opcode: '0x0218', label: '0x0218 · Normal Wash / Cotton Dry' },
  { opcode: '0x001A', label: '0x001A · Delicate & Wool' },
  { opcode: '0x001C', label: '0x001C · Permanent Press' },
  { opcode: '0x001D', label: '0x001D · Heavy Duty & Bedding' },
  { opcode: '0x001F', label: '0x001F · Hot Water Sanitize' },
];

export const DeviceIntelligenceModule: React.FC<DeviceIntelligenceModuleProps> = ({
  tokenInput: controlledTokenInput,
  onTokenInputChange,
  maxAgeHours: controlledMaxAgeHours,
  onMaxAgeHoursChange,
  hardwareGeneration: controlledHardwareGen,
  onHardwareGenerationChange,
  expectedFingerprintHex: controlledExpectedFp,
  onExpectedFingerprintHexChange,
  onRunUnifiedDiagnostic,
}) => {
  const { connectedDevice, services, readCharacteristic } = useBluetooth();

  const [useReferenceFallback, setUseReferenceFallback] = useState<boolean>(false);
  const [targetCommand, setTargetCommand] = useState<DeviceIntelCommand>('wash_start');
  const [cycleOpcode, setCycleOpcode] = useState<string>('0x0218');
  const [customIntent, setCustomIntent] = useState<string>('');
  const [isRefreshingLive, setIsRefreshingLive] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [result, setResult] = useState<{
    model: string;
    generatedAt: string;
    intelligence: DeviceIntelligencePayload;
    assembledFrame: AssembledTlvFrame;
  } | null>(null);

  // Local fallback state when not controlled by IntegrationHub
  const [localTokenInput, setLocalTokenInput] = useState<string>('');
  const [localMaxAgeHours, setLocalMaxAgeHours] = useState<TokenReplayWindowHours>(24);
  const [localHardwareGen, setLocalHardwareGen] = useState<TokenHardwareGeneration>('gen2');
  const [localExpectedFp, setLocalExpectedFp] = useState<string>('');
  const [parsedToken168, setParsedToken168] = useState<ParsedToken168Result | null>(null);
  const [includeToken168Telemetry, setIncludeToken168Telemetry] = useState<boolean>(false);

  // Authorized Session Provisioning (Server Proxy / Custom HTTPS)
  const [provisioningMode, setProvisioningMode] = useState<ProvisioningMode>('operator_proxy');
  const [customBackendUrl, setCustomBackendUrl] = useState<string>('');
  const [isFetchingSession, setIsFetchingSession] = useState<boolean>(false);
  const [sessionFetchStatus, setSessionFetchStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const tokenInput = controlledTokenInput !== undefined ? controlledTokenInput : localTokenInput;
  const setTokenInput = onTokenInputChange || setLocalTokenInput;
  const maxAgeHours = controlledMaxAgeHours !== undefined ? controlledMaxAgeHours : localMaxAgeHours;
  const setMaxAgeHours = onMaxAgeHoursChange || setLocalMaxAgeHours;
  const hardwareGeneration =
    controlledHardwareGen !== undefined ? controlledHardwareGen : localHardwareGen;
  const setHardwareGeneration = onHardwareGenerationChange || setLocalHardwareGen;
  const expectedFingerprintHex =
    controlledExpectedFp !== undefined ? controlledExpectedFp : localExpectedFp;
  const setExpectedFingerprintHex = onExpectedFingerprintHexChange || setLocalExpectedFp;

  const isLiveMode = Boolean(connectedDevice?.connected && services.length > 0 && !useReferenceFallback);

  const activeGattServices: GattServiceWireSummary[] = useMemo(() => {
    if (isLiveMode) {
      return services.map((svc) => ({
        uuid: svc.uuid,
        label: svc.label,
        isPrimary: svc.isPrimary,
        characteristics: svc.characteristics.map((ch) => {
          const props: string[] = [];
          if (ch.properties.read) props.push('read');
          if (ch.properties.write) props.push('write');
          if (ch.properties.writeWithoutResponse) props.push('writeWithoutResponse');
          if (ch.properties.notify) props.push('notify');
          if (ch.properties.indicate) props.push('indicate');
          return {
            uuid: ch.uuid,
            label: ch.label,
            properties: props,
            valueHex: ch.valueHex,
            valueUtf8: ch.valueUtf8,
            byteLength: ch.byteLength,
          };
        }),
      }));
    }

    return BLUKEY_GATT_SERVICES.map((svc) => ({
      uuid: svc.uuid.toLowerCase(),
      label: svc.name,
      isPrimary: true,
      characteristics: svc.characteristics.map((ch) => ({
        uuid: ch.uuid.toLowerCase(),
        label: ch.name,
        properties: ch.properties.map((p) => p.toLowerCase().replace(/\s+/g, '')),
        valueHex: ch.capturedValueHex.replace(/[^0-9a-fA-F]/g, '').toUpperCase(),
        valueUtf8: ch.parsedDescription.slice(0, 120),
        byteLength: ch.byteLength || 0,
      })),
    }));
  }, [isLiveMode, services]);

  const activeMetadata = useMemo(() => {
    if (isLiveMode && connectedDevice) {
      return buildTelemetrySnapshotFromDevice(connectedDevice, services);
    }
    return buildReferenceBluKeySnapshot();
  }, [isLiveMode, connectedDevice, services]);

  const totalCharacteristicsCount = useMemo(
    () => activeGattServices.reduce((acc, svc) => acc + svc.characteristics.length, 0),
    [activeGattServices]
  );

  const handleRefreshLiveRegisters = async () => {
    if (!connectedDevice?.connected) return;
    setIsRefreshingLive(true);
    try {
      if (connectedDevice.hasPayRangeService) {
        await readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.MACHINE_STATUS);
        await readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.SESSION_NONCE);
        await readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.CAPABILITY_MAP);
      }
    } finally {
      setIsRefreshingLive(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadBlueprint = () => {
    if (!result) return;
    const bundle = {
      generatedAt: result.generatedAt,
      model: result.model,
      sourceMode: isLiveMode ? 'live_gatt' : 'reference_blukey_gatt',
      deviceMetadata: activeMetadata,
      gattServicesAnalyzed: activeGattServices.length,
      characteristicsAnalyzed: totalCharacteristicsCount,
      intelligence: result.intelligence,
      assembledFrame: result.assembledFrame,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blukey_tlv_blueprint_${targetCommand}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const defaultDeviceFingerprint = useMemo(() => {
    const clean = (activeMetadata.systemIdHex || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    return clean.length >= 16 ? clean.slice(0, 16) : '483B00FEFFE8797C';
  }, [activeMetadata.systemIdHex]);

  const handleFetchAuthorizedSession = async () => {
    setIsFetchingSession(true);
    setSessionFetchStatus(null);
    try {
      const resp = await fetch('/api/payrange/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: provisioningMode,
          customEndpointUrl: provisioningMode === 'custom_backend' ? customBackendUrl.trim() : undefined,
          deviceId: connectedDevice?.id || activeMetadata.serialNumber || defaultDeviceFingerprint,
          machineId: activeMetadata.deviceName || 'PayRange BluKey',
          sessionNonceHex: activeMetadata.sessionNonceHex || undefined,
          cycleOpcode,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Operator session request failed (HTTP ${resp.status}).`);
      }
      if (!data?.normalizedHex) {
        throw new Error('Operator endpoint responded without a valid token payload.');
      }
      setTokenInput(data.normalizedHex);
      setSessionFetchStatus({
        type: 'success',
        message: `Authorized ${data.byteLength}-byte session frame fetched from ${data.endpointHost} (${data.inputFormat.toUpperCase()}). Inspect offsets below before BLE dispatch.`,
      });
    } catch (err: unknown) {
      setSessionFetchStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to reach authorized PayRange Operator session proxy.',
      });
    } finally {
      setIsFetchingSession(false);
    }
  };

  const handleRunIntelligence = async () => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const token168Summary =
        includeToken168Telemetry && parsedToken168
          ? buildToken168TelemetrySummary(parsedToken168, {
              maxAgeHours,
              hardwareGeneration,
            })
          : null;

      const resp = await fetch('/api/gemini/device-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gattServices: activeGattServices,
          deviceMetadata: activeMetadata,
          targetCommand,
          cycleOpcode,
          customIntent: customIntent.trim(),
          token168Summary,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Device Intelligence request failed (HTTP ${resp.status}).`);
      }
      if (!data?.intelligence || !data?.assembledFrame) {
        throw new Error('Server did not return a complete Device Intelligence payload.');
      }

      setResult({
        model: data.model || 'gemini-4-hydrogen',
        generatedAt: data.generatedAt || new Date().toISOString(),
        intelligence: data.intelligence as DeviceIntelligencePayload,
        assembledFrame: data.assembledFrame as AssembledTlvFrame,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach Gemini Device Intelligence service.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Action */}
      <section className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-indigo-500/35 shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center flex-shrink-0">
              <Brain className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-extrabold text-white">
                  Gemini Device Intelligence &amp; PayRange TLV Builder
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold border inline-flex items-center gap-1 ${
                    isLiveMode
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                  }`}
                >
                  {isLiveMode ? (
                    <BluetoothConnected className="w-3 h-3" />
                  ) : (
                    <Database className="w-3 h-3" />
                  )}
                  <span>
                    {isLiveMode
                      ? `Live GATT (${activeGattServices.length} svcs · ${totalCharacteristicsCount} chars)`
                      : `Reference BluKey GATT (${activeGattServices.length} svcs · ${totalCharacteristicsCount} chars)`}
                  </span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Analyzes live GATT service/characteristic signatures and synthesizes byte-exact PayRange Proprietary TLV command blueprints for BF03260C.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {connectedDevice?.connected && (
              <button
                type="button"
                onClick={handleRefreshLiveRegisters}
                disabled={isRefreshingLive}
                className="px-3.5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshingLive ? 'animate-spin' : ''}`} />
                <span>Refresh Live GATT</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRunIntelligence}
              disabled={isAnalyzing}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
            >
              {isAnalyzing ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isAnalyzing ? 'Analyzing Signature & TLV...' : 'Analyze Signature & Generate TLV'}</span>
            </button>
          </div>
        </div>

        {/* Two-Column Input Controls: Live GATT Snapshot + Command Intent */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: GATT Signature Input Preview */}
          <div className="lg:col-span-5 p-4 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>GATT Signature Feed</span>
              </span>
              {connectedDevice?.connected && (
                <button
                  type="button"
                  onClick={() => setUseReferenceFallback((v) => !v)}
                  className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
                >
                  {useReferenceFallback ? 'Switch to Live BLE' : 'Use Reference Capture'}
                </button>
              )}
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {activeGattServices.map((svc) => (
                <div
                  key={svc.uuid}
                  className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200 truncate">{svc.label}</span>
                    <span className="font-mono text-[10px] text-cyan-300 flex-shrink-0">
                      {svc.characteristics.length} char{svc.characteristics.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] text-slate-400 truncate">{svc.uuid}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-800/80">
              <div>
                <span className="text-[10px] uppercase text-slate-500 block">MAC / System ID</span>
                <span className="font-mono text-slate-200 truncate block">
                  {activeMetadata.macAddress || activeMetadata.systemIdHex || '--'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-500 block">Capability Vector</span>
                <span className="font-mono text-cyan-300 truncate block">
                  {activeMetadata.capabilityHex ? `0x${activeMetadata.capabilityHex.slice(0, 14)}…` : '--'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Command Target & Cycle Opcode */}
          <div className="lg:col-span-7 p-4 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-3.5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-300 block">
                Tailored PayRange TLV Command Intent
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'wash_start', label: 'Wash Start' },
                  { id: 'dry_start', label: 'Dry Start' },
                  { id: 'session_handshake', label: 'Session Init' },
                  { id: 'status_query', label: 'Status Query' },
                ].map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => setTargetCommand(cmd.id as DeviceIntelCommand)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      targetCommand === cmd.id
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {cmd.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="intel-cycle-opcode" className="text-xs font-semibold text-slate-300 block">
                  Target Cycle Opcode (from 99564A02)
                </label>
                <select
                  id="intel-cycle-opcode"
                  value={cycleOpcode}
                  onChange={(e) => setCycleOpcode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-200 focus:outline-none focus:border-indigo-400"
                >
                  {CYCLE_OPCODE_PRESETS.map((opt) => (
                    <option key={opt.opcode} value={opt.opcode}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="intel-custom-intent" className="text-xs font-semibold text-slate-300 block">
                  Custom Machine / Session Notes (optional)
                </label>
                <input
                  id="intel-custom-intent"
                  type="text"
                  value={customIntent}
                  onChange={(e) => setCustomIntent(e.target.value)}
                  placeholder="e.g., Speed Queen Washer #4, BluKey Pulse"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            {/* Optional 168-Byte Structural Telemetry Alignment Toggle */}
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500/40 cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={includeToken168Telemetry}
                onChange={(e) => setIncludeToken168Telemetry(e.target.checked)}
                className="mt-0.5 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
              />
              <div className="min-w-0 text-[11px] leading-relaxed">
                <span className="font-semibold text-white block">
                  Include 168-Byte Structural Telemetry in Gemini Analysis (Optional)
                </span>
                <span className="text-slate-400 block">
                  Attaches only non-sensitive frame metadata (byte length, A5A5A5A5 delimiter, balance flag, timestamp age, fingerprint match) from the inspector below—never raw crypto bytes or keys.
                  {includeToken168Telemetry && !parsedToken168 && (
                    <span className="text-amber-300 font-medium"> Load or paste a 168-byte token below to attach summary.</span>
                  )}
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Honest Error Feedback */}
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-950/45 border border-rose-500/45 text-xs text-rose-100 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Device Intelligence Request Failed</p>
              <p className="mt-0.5 opacity-90">{errorMsg}</p>
            </div>
          </div>
        )}
      </section>

      {/* 168-Byte BF03260C Authorized Session Provisioning & Protocol Inspector */}
      <section className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-cyan-500/35 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Authorized 168-Byte Session Provisioning &amp; Protocol Inspector
            </h3>
            <p className="text-xs text-slate-400">
              Fetch pre-signed 168-byte BF03260C tokens via the server-side Operator proxy or custom HTTPS Operator backend, then inspect offsets and replay guards.
            </p>
          </div>
          {onRunUnifiedDiagnostic && (
            <button
              type="button"
              onClick={onRunUnifiedDiagnostic}
              className="self-start md:self-center px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 flex-shrink-0 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Verify Frame in Unified Diagnostic</span>
            </button>
          )}
        </div>

        {/* Provisioning Source Controls */}
        <div className="p-3.5 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setProvisioningMode('operator_proxy');
                  setSessionFetchStatus(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                  provisioningMode === 'operator_proxy'
                    ? 'bg-blue-600 text-white border-blue-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>Operator API Proxy</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProvisioningMode('custom_backend');
                  setSessionFetchStatus(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                  provisioningMode === 'custom_backend'
                    ? 'bg-blue-600 text-white border-blue-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Custom HTTPS Backend</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleFetchAuthorizedSession}
              disabled={
                isFetchingSession ||
                (provisioningMode === 'custom_backend' && !customBackendUrl.trim())
              }
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              {isFetchingSession ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{isFetchingSession ? 'Requesting Session...' : 'Fetch Authorized Token'}</span>
            </button>
          </div>

          {provisioningMode === 'operator_proxy' ? (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Calls <code className="font-mono text-cyan-300">POST /api/payrange/sessions</code>, forwarding to{' '}
              <code className="font-mono text-cyan-300">https://api.payrange.com/operator/v1/sessions</code> using server-held{' '}
              <code className="font-mono text-slate-200">PAYRANGE_OPERATOR_API_KEY</code> credentials.
            </p>
          ) : (
            <div className="space-y-1">
              <label
                htmlFor="hub-custom-operator-url"
                className="text-[11px] font-semibold text-slate-300 block"
              >
                Authorized External Operator Backend URL (HTTPS only)
              </label>
              <input
                id="hub-custom-operator-url"
                type="url"
                value={customBackendUrl}
                onChange={(e) => setCustomBackendUrl(e.target.value)}
                placeholder="https://operator-gateway.example.com/payrange/sessions"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          )}

          {sessionFetchStatus && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                sessionFetchStatus.type === 'success'
                  ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
              }`}
            >
              {sessionFetchStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              )}
              <span className="break-words">{sessionFetchStatus.message}</span>
            </div>
          )}
        </div>

        <Token168Inspector
          tokenInput={tokenInput}
          onTokenInputChange={setTokenInput}
          maxAgeHours={maxAgeHours}
          onMaxAgeHoursChange={setMaxAgeHours}
          hardwareGeneration={hardwareGeneration}
          onHardwareGenerationChange={setHardwareGeneration}
          expectedFingerprintHex={expectedFingerprintHex}
          onExpectedFingerprintHexChange={setExpectedFingerprintHex}
          defaultDeviceFingerprint={defaultDeviceFingerprint}
          onParsedChange={setParsedToken168}
        />
      </section>

      {/* Structured Output */}
      {result && (
        <div className="space-y-5">
          {/* 1. Device Signature Analysis */}
          <section className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white">
                    Device Signature Analysis
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    {result.model} • {new Date(result.generatedAt).toLocaleTimeString()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 text-xs font-semibold">
                  {result.intelligence.deviceSignatureAnalysis.hardwareClassification}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-mono font-bold">
                  Confidence: {result.intelligence.deviceSignatureAnalysis.signatureConfidence}
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {result.intelligence.deviceSignatureAnalysis.fingerprintSummary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 block">
                  Chipset, Firmware &amp; Decoded Opcodes
                </span>
                <p className="text-slate-300 leading-relaxed">
                  {result.intelligence.deviceSignatureAnalysis.chipsetAndFirmwareAssessment}
                </p>
                {result.intelligence.deviceSignatureAnalysis.capabilityOpcodesDecoded.length > 0 && (
                  <ul className="space-y-1 font-mono text-cyan-200 pt-1">
                    {result.intelligence.deviceSignatureAnalysis.capabilityOpcodesDecoded.map((op, i) => (
                      <li key={i}>• {op}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block">
                  GATT Signature Checks &amp; Flags
                </span>
                {result.intelligence.deviceSignatureAnalysis.gattAnomalyFlags.length > 0 ? (
                  <ul className="space-y-1.5 text-slate-300">
                    {result.intelligence.deviceSignatureAnalysis.gattAnomalyFlags.map((flag, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                        <span>{flag}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-2 text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>All expected PayRange BluKey GATT markers verified.</span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. Tailored PayRange Proprietary TLV Command Payload */}
          <section className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-cyan-500/35 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white">
                    Tailored PayRange TLV Payload: {result.intelligence.tlvCommandPayload.commandIntentLabel}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Target: {result.intelligence.tlvCommandPayload.targetCharacteristicUuid} ·{' '}
                    {result.intelligence.tlvCommandPayload.writeMode} · Watchdog{' '}
                    {result.intelligence.tlvCommandPayload.watchdogLimitSeconds}s
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('tlv_hex', result.assembledFrame.frameHex)}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {copiedKey === 'tlv_hex' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'tlv_hex' ? 'TLV Hex Copied' : 'Copy TLV Hex'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBlueprint}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Export Blueprint JSON</span>
                </button>
              </div>
            </div>

            {/* Byte-Exact Assembled TLV Frame */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-300">
                  Assembled Proprietary TLV Hex Frame ({result.assembledFrame.totalBytes} bytes)
                </span>
                <span className="font-mono text-emerald-300">
                  {result.assembledFrame.valid ? 'Round-Trip TLV Validated' : 'Check Frame Length'}
                  {result.assembledFrame.hasUnsignedSignatureSlot ? ' · Includes 32B HMAC-SHA256 Slot' : ''}
                </span>
              </div>
              <code className="block font-mono text-xs text-cyan-200 break-all select-all leading-relaxed bg-slate-900/90 p-3 rounded-xl border border-slate-800">
                {result.assembledFrame.frameHex || '--'}
              </code>
            </div>

            {/* Field-by-Field TLV Breakdown — Stacked Cards on Mobile, Table on Tablet/Desktop */}
            <div className="sm:hidden space-y-2.5">
              {result.assembledFrame.fields.map((field, idx) => (
                <div
                  key={`mobile-${field.normalizedTagHex}-${idx}`}
                  className={`p-3 rounded-2xl border space-y-2 text-xs ${
                    field.requiresServerSignature
                      ? 'bg-amber-950/20 border-amber-500/35'
                      : 'bg-slate-950/85 border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-cyan-300">
                        {field.normalizedTagHex}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {field.lengthBytes}B
                      </span>
                      <span className="font-semibold text-white">{field.fieldName}</span>
                    </div>
                    {field.requiresServerSignature && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-mono inline-flex items-center gap-1 whitespace-nowrap">
                        <Lock className="w-2.5 h-2.5" />
                        HMAC-SHA256 Server Slot
                      </span>
                    )}
                  </div>
                  <code className="block font-mono text-[11px] text-cyan-200 break-all bg-slate-900/90 px-2.5 py-1.5 rounded-lg border border-slate-800">
                    {field.normalizedValueHex || '(empty)'}
                  </code>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{field.purpose}</p>
                </div>
              ))}
            </div>

            <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-900/70">
                    <th className="py-2.5 px-3 font-semibold">Tag</th>
                    <th className="py-2.5 px-3 font-semibold">Len</th>
                    <th className="py-2.5 px-3 font-semibold">Field</th>
                    <th className="py-2.5 px-3 font-semibold">Value (Hex)</th>
                    <th className="py-2.5 px-3 font-semibold hidden md:table-cell">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {result.assembledFrame.fields.map((field, idx) => (
                    <tr
                      key={`${field.normalizedTagHex}-${idx}`}
                      className={field.requiresServerSignature ? 'bg-amber-950/20' : 'hover:bg-slate-900/40'}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-cyan-300 whitespace-nowrap align-top">
                        {field.normalizedTagHex}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap align-top">
                        {field.lengthBytes}B
                      </td>
                      <td className="py-2.5 px-3 text-white font-semibold align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{field.fieldName}</span>
                          {field.requiresServerSignature && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-mono inline-flex items-center gap-1 whitespace-nowrap">
                              <Lock className="w-2.5 h-2.5" />
                              HMAC-SHA256 Server Slot
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-cyan-200 break-all max-w-[220px] align-top">
                        {field.normalizedValueHex || '(empty)'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 hidden md:table-cell align-top">
                        {field.purpose}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Operator REST API Signing Request Body */}
            <div className="rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-300 break-all min-w-0">
                  POST https://api.payrange.com/operator/v1/sessions (Server-Side HMAC-SHA256 Signing Body)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'rest_body',
                      result.intelligence.tlvCommandPayload.operatorRestSigningBodyJson
                    )
                  }
                  className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1 font-semibold flex-shrink-0"
                >
                  {copiedKey === 'rest_body' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'rest_body' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-3.5 text-[11px] font-mono text-cyan-200 whitespace-pre-wrap break-all overflow-x-auto leading-relaxed">
                {(() => {
                  const raw = result.intelligence.tlvCommandPayload.operatorRestSigningBodyJson;
                  try {
                    return JSON.stringify(JSON.parse(raw), null, 2);
                  } catch {
                    return raw;
                  }
                })()}
              </pre>
            </div>

            {/* Transparent Authorization Safeguard */}
            <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/35 text-xs text-emerald-100 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{result.intelligence.tlvCommandPayload.signingWorkflowNote}</span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
