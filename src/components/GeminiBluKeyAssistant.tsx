import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  Download,
  ShieldCheck,
  AlertTriangle,
  Mail,
  Cpu,
  Activity,
  Terminal,
  FileText,
  BluetoothConnected,
  Bookmark,
  Database,
} from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';
import { SavedMachineProfile, MachineCycleSetting } from '../utils/profileStorage';
import {
  BluKeyTelemetrySnapshot,
  GeminiBluKeyAnalysisResult,
  GeminiBluKeyTask,
  buildReferenceBluKeySnapshot,
  buildTelemetrySnapshotFromDevice,
  buildTelemetrySnapshotFromProfile,
} from '../utils/blukeySupportDossier';

interface GeminiBluKeyAssistantProps {
  savedProfiles: SavedMachineProfile[];
  activeProfile: SavedMachineProfile | null;
  selectedCycle?: MachineCycleSetting | null;
  applianceMode: 'washer' | 'dryer';
}

export const GeminiBluKeyAssistant: React.FC<GeminiBluKeyAssistantProps> = ({
  savedProfiles,
  activeProfile,
  selectedCycle,
  applianceMode,
}) => {
  const { connectedDevice, services } = useBluetooth();

  const [sourceChoice, setSourceChoice] = useState<'auto' | 'reference' | string>('auto');
  const [task, setTask] = useState<GeminiBluKeyTask>(() =>
    applianceMode === 'dryer' ? 'dry_start' : 'wash_start'
  );
  const [operatorNotes, setOperatorNotes] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    model: string;
    generatedAt: string;
    analysis: GeminiBluKeyAnalysisResult;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeSnapshot: BluKeyTelemetrySnapshot = useMemo(() => {
    if (sourceChoice === 'reference') {
      return buildReferenceBluKeySnapshot();
    }
    if (sourceChoice !== 'auto') {
      const picked = savedProfiles.find((p) => p.id === sourceChoice);
      if (picked) return buildTelemetrySnapshotFromProfile(picked);
    }
    if (connectedDevice && connectedDevice.connected) {
      return buildTelemetrySnapshotFromDevice(connectedDevice, services);
    }
    if (activeProfile) {
      return buildTelemetrySnapshotFromProfile(activeProfile);
    }
    return buildReferenceBluKeySnapshot();
  }, [sourceChoice, connectedDevice, services, savedProfiles, activeProfile]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadDossierJson = () => {
    if (!result) return;
    const bundle = {
      generatedAt: result.generatedAt,
      model: result.model,
      telemetrySnapshot: activeSnapshot,
      analysis: result.analysis,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payrange_blukey_support_dossier_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/gemini/analyze-blukey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceTelemetry: activeSnapshot,
          requestedTask: task,
          cycleName: selectedCycle?.name || (task === 'dry_start' ? 'Standard Cotton Dry' : 'Normal Wash'),
          cycleOpcode: selectedCycle?.opcode || '0x0218',
          operatorNotes: operatorNotes.trim(),
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Analysis request failed (HTTP ${resp.status}).`);
      }
      if (!data?.analysis) {
        throw new Error('Server did not return a structured BluKey analysis.');
      }
      setResult({
        model: data.model || 'gemini-4-hydrogen',
        generatedAt: data.generatedAt || new Date().toISOString(),
        analysis: data.analysis as GeminiBluKeyAnalysisResult,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini BluKey analysis service.';
      setErrorMsg(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const sourceBadge =
    activeSnapshot.source === 'live_ble'
      ? { label: 'Live Connected BluKey', icon: BluetoothConnected, cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
      : activeSnapshot.source === 'saved_profile'
      ? { label: 'Saved BluKey Profile', icon: Bookmark, cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' }
      : { label: 'Captured BluKey Reference', icon: Database, cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' };

  const SourceIcon = sourceBadge.icon;

  return (
    <section
      aria-label="Gemini BluKey AI Decoder and PayRange Support Dossier"
      className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-indigo-500/35 shadow-xl space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                4. Gemini BluKey AI Decoder &amp; Support Dossier
              </h2>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold border inline-flex items-center gap-1 ${sourceBadge.cls}`}
              >
                <SourceIcon className="w-3 h-3" />
                <span>{sourceBadge.label}</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Ingests real BluKey GATT telemetry to decode hardware profiles, map authorized Wash/Dry Start handshakes, and draft PayRange Support tickets with Serial &amp; System IDs.
            </p>
          </div>
        </div>

        <button
          onClick={handleAnalyze}
          disabled={isAnalyzing}
          className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
        >
          {isAnalyzing ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>{isAnalyzing ? 'Analyzing BluKey Data...' : 'Analyze with Gemini'}</span>
        </button>
      </div>

      {/* Controls: Data Source + Task Selector + Operator Goal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Telemetry Source & Live Identifier Preview */}
        <div className="lg:col-span-5 p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="gemini-source-select" className="text-xs font-semibold text-slate-300 block">
              BluKey Telemetry Input
            </label>
            <select
              id="gemini-source-select"
              value={sourceChoice}
              onChange={(e) => setSourceChoice(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-400"
            >
              <option value="auto">
                Auto ({connectedDevice?.connected ? `Live: ${connectedDevice.name}` : activeProfile ? `Saved: ${activeProfile.customName}` : 'Captured BluKey Reference'})
              </option>
              {savedProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Saved Profile: {p.customName} ({p.serialNumber || p.macAddress})
                </option>
              ))}
              <option value="reference">Reference BluKey Capture (48:3B:00:E8:79:7C)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase block">Serial (2A25)</span>
              <span className="font-mono text-cyan-300 truncate block">
                {activeSnapshot.serialNumber || 'Not exposed (check sticker)'}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase block">System ID (2A23)</span>
              <span className="font-mono text-slate-200 truncate block">
                {activeSnapshot.systemIdHex || '--'}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase block">MAC / Device</span>
              <span className="font-mono text-slate-200 truncate block">
                {activeSnapshot.macAddress || activeSnapshot.deviceName}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase block">Firmware / Status</span>
              <span className="font-mono text-emerald-300 truncate block">
                FW {activeSnapshot.firmwareRevision || '?'} · {activeSnapshot.machineStatusHex ? `0x${activeSnapshot.machineStatusHex}` : 'Standby'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Task Selection & Custom Operator Goal */}
        <div className="lg:col-span-7 p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-300 block">Target Task for Gemini</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'wash_start', label: 'Wash Start Plan' },
                { id: 'dry_start', label: 'Dry Start Plan' },
                { id: 'diagnostic_profile', label: 'Decode Profile' },
                { id: 'support_dossier', label: 'Support Ticket' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTask(item.id as GeminiBluKeyTask)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    task === item.id
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="gemini-operator-notes" className="text-xs font-semibold text-slate-300 block">
              Custom Task / Support Notes (optional)
            </label>
            <input
              id="gemini-operator-notes"
              type="text"
              value={operatorNotes}
              onChange={(e) => setOperatorNotes(e.target.value)}
              placeholder="e.g., Washer #2 in Bldg A — need authorized Wash Start API spec for cycle 0x0218"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
            />
          </div>
        </div>
      </div>

      {/* Honest Error Feedback */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-950/45 border border-rose-500/45 text-xs text-rose-100 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-white">Gemini Analysis Unavailable</p>
            <p className="mt-0.5 opacity-90">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Structured Gemini Analysis Output */}
      {result && (
        <div className="space-y-4 pt-2 border-t border-slate-800">
          {/* Executive Summary */}
          <div className="p-4 rounded-2xl bg-indigo-950/35 border border-indigo-500/35 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Gemini Decode Summary
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {result.model} • {new Date(result.generatedAt).toLocaleTimeString()}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
              {result.analysis.summary}
            </p>
          </div>

          {/* Decoded Profile + Health Readiness */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span>Decoded BluKey Profile</span>
              </div>
              <div className="space-y-2 text-xs text-slate-300">
                <p>
                  <strong className="text-white">Identity:</strong> {result.analysis.decodedHardwareProfile.deviceIdentity}
                </p>
                <p>
                  <strong className="text-white">Serial Status:</strong> {result.analysis.decodedHardwareProfile.serialStatus}
                </p>
                <p>
                  <strong className="text-white">Firmware:</strong> {result.analysis.decodedHardwareProfile.firmwareAssessment}
                </p>
              </div>
              {result.analysis.decodedHardwareProfile.capabilityDecode.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Decoded Capabilities</span>
                  <ul className="space-y-1 text-xs text-cyan-200 font-mono">
                    {result.analysis.decodedHardwareProfile.capabilityDecode.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>Health, RF &amp; Watchdog Readiness</span>
              </div>
              <div className="space-y-2 text-xs text-slate-300">
                <p>
                  <strong className="text-white">Readiness:</strong> {result.analysis.healthAndInterlockAssessment.readinessStatus}
                </p>
                <p>
                  <strong className="text-white">RF Signal:</strong> {result.analysis.healthAndInterlockAssessment.rfSignalGuidance}
                </p>
                <p>
                  <strong className="text-white">Watchdog Guard:</strong> {result.analysis.healthAndInterlockAssessment.watchdogRiskNotes}
                </p>
              </div>
              {result.analysis.healthAndInterlockAssessment.recommendedNextChecks.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                  {result.analysis.healthAndInterlockAssessment.recommendedNextChecks.map((chk, idx) => (
                    <li key={idx}>{chk}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Software-Defined Authorized Handshake Plan */}
          <div className="p-4 rounded-2xl bg-slate-950/85 border border-cyan-500/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Terminal className="w-4 h-4 text-cyan-400" />
                <span>
                  Software-Defined Handshake Plan: {result.analysis.authorizedCommandPlan.targetTaskLabel}
                </span>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Write: {result.analysis.authorizedCommandPlan.targetWriteCharacteristic} · Watchdog{' '}
                {result.analysis.authorizedCommandPlan.watchdogWindowSeconds}s
              </span>
            </div>

            <ol className="space-y-1.5 text-xs text-slate-200 list-decimal list-inside">
              {result.analysis.authorizedCommandPlan.stepByStepHandshake.map((step, idx) => (
                <li key={idx} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>

            <div className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
              <div className="px-3 py-1.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-slate-400">
                  Authorized PayRange Operator API Request Payload (HTTPS TLSv1.3)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'api_payload',
                      result.analysis.authorizedCommandPlan.operatorApiRequestTemplateJson
                    )
                  }
                  className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1 font-semibold"
                >
                  {copiedKey === 'api_payload' ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedKey === 'api_payload' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-3 text-[11px] font-mono text-cyan-200 overflow-x-auto leading-relaxed">
                {(() => {
                  const raw = result.analysis.authorizedCommandPlan.operatorApiRequestTemplateJson;
                  try {
                    return JSON.stringify(JSON.parse(raw), null, 2);
                  } catch {
                    return raw;
                  }
                })()}
              </pre>
            </div>

            <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{result.analysis.authorizedCommandPlan.authorizationNote}</span>
            </div>
          </div>

          {/* PayRange Support Dossier */}
          <div className="p-4 rounded-2xl bg-slate-950/85 border border-blue-500/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Mail className="w-4 h-4 text-blue-400" />
                <span>PayRange Support Dossier ({result.analysis.payRangeSupportDossier.emailRecipient})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'support_email',
                      `To: ${result.analysis.payRangeSupportDossier.emailRecipient}\nSubject: ${result.analysis.payRangeSupportDossier.emailSubject}\n\n${result.analysis.payRangeSupportDossier.emailBody}`
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {copiedKey === 'support_email' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'support_email' ? 'Ticket Copied' : 'Copy Support Ticket'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadDossierJson}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Download JSON</span>
                </button>
              </div>
            </div>

            {/* Captured Identifiers Checklist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {result.analysis.payRangeSupportDossier.capturedIdentifiersChecklist.map((row, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase text-slate-400 font-semibold truncate">{row.field}</span>
                    <span className="text-[10px] font-mono text-cyan-300 flex-shrink-0">{row.status}</span>
                  </div>
                  <p className="font-mono text-white truncate">{row.value}</p>
                </div>
              ))}
            </div>

            {/* Draft Email Preview */}
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-300">
                <FileText className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                <strong className="text-white">Subject:</strong>
                <span>{result.analysis.payRangeSupportDossier.emailSubject}</span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-slate-200 leading-relaxed pt-2 border-t border-slate-800">
                {result.analysis.payRangeSupportDossier.emailBody}
              </pre>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
