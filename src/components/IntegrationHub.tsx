import React, { useState, useCallback } from 'react';
import {
  Globe,
  Terminal,
  CheckSquare,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Building2,
  KeyRound,
  Sparkles,
  Cpu,
  Layers,
  Lock,
  Brain,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { SwiftCodeViewer } from './SwiftCodeViewer';
import { RoadmapChecklist } from './RoadmapChecklist';
import { DeviceIntelligenceModule } from './DeviceIntelligenceModule';
import { PAYRANGE_COMMERCIAL_SPECS } from '../data/payrangeCommercialSpecs';
import {
  PAYRANGE_DOMAIN_SECURITY,
  evaluateGattAgainstDomainSecurity,
  type GattProtocolDiagnosticReport,
} from '../data/payrangeDomainSecurity';
import type {
  TokenHardwareGeneration,
  TokenReplayWindowHours,
} from '../data/payrangeToken168';
import { BLUKEY_GATT_SERVICES } from '../data/blukeyGattDatabase';
import { useBluetooth } from '../context/BluetoothContext';
import {
  buildReferenceBluKeySnapshot,
  buildTelemetrySnapshotFromDevice,
} from '../utils/blukeySupportDossier';

type IntegrationSubTab = 'intelligence' | 'api' | 'swift' | 'roadmap';

export const IntegrationHub: React.FC = () => {
  const { connectedDevice, services } = useBluetooth();
  const [subTab, setSubTab] = useState<IntegrationSubTab>('intelligence');
  const [operatorEndpointUrl, setOperatorEndpointUrl] = useState<string>(
    'https://api.payrange.com/operator/v1/sessions'
  );
  const [diagnosticReport, setDiagnosticReport] =
    useState<GattProtocolDiagnosticReport | null>(null);

  // Shared 168-byte BF03260C token inspector & pre-flight validation state
  const [hubTokenInput, setHubTokenInput] = useState<string>('');
  const [hubMaxAgeHours, setHubMaxAgeHours] = useState<TokenReplayWindowHours>(24);
  const [hubHardwareGen, setHubHardwareGen] = useState<TokenHardwareGeneration>('gen2');
  const [hubExpectedFp, setHubExpectedFp] = useState<string>('');

  const runProtocolDiagnostic = useCallback(
    (overrideEndpoint?: string) => {
      const targetUrl =
        overrideEndpoint !== undefined ? overrideEndpoint : operatorEndpointUrl;
      const isLive = Boolean(connectedDevice?.connected && services.length > 0);
      const snapshot =
        isLive && connectedDevice
          ? buildTelemetrySnapshotFromDevice(connectedDevice, services)
          : buildReferenceBluKeySnapshot();

      const serviceUuids = isLive
        ? services.map((s) => s.uuid)
        : BLUKEY_GATT_SERVICES.map((s) => s.uuid);

      const characteristicUuids = isLive
        ? services.flatMap((s) => s.characteristics.map((c) => c.uuid))
        : BLUKEY_GATT_SERVICES.flatMap((s) => s.characteristics.map((c) => c.uuid));

      const writableCharacteristicUuids = isLive
        ? services.flatMap((s) =>
            s.characteristics
              .filter((c) => c.properties.write || c.properties.writeWithoutResponse)
              .map((c) => c.uuid)
          )
        : BLUKEY_GATT_SERVICES.flatMap((s) =>
            s.characteristics
              .filter((c) =>
                c.properties.some((p) => p.toLowerCase().includes('write'))
              )
              .map((c) => c.uuid)
          );

      const resolvedExpectedFp =
        hubExpectedFp.trim() ||
        (snapshot.systemIdHex || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase().slice(0, 16);

      const report = evaluateGattAgainstDomainSecurity(
        {
          source: isLive ? 'live_ble' : 'reference_capture',
          deviceName: snapshot.deviceName,
          serviceUuids,
          characteristicUuids,
          writableCharacteristicUuids,
          systemIdHex: snapshot.systemIdHex,
          serialNumber: snapshot.serialNumber,
          sessionNonceHex: snapshot.sessionNonceHex,
          machineStatusHex: snapshot.machineStatusHex,
          operatorEndpointUrl: targetUrl,
          browserIsSecureContext:
            typeof window !== 'undefined' ? window.isSecureContext : true,
          token168: hubTokenInput.trim()
            ? {
                rawInput: hubTokenInput,
                maxAgeHours: hubMaxAgeHours,
                hardwareGeneration: hubHardwareGen,
                expectedFingerprintHex: resolvedExpectedFp,
              }
            : null,
        },
        PAYRANGE_DOMAIN_SECURITY
      );

      setDiagnosticReport(report);
    },
    [
      connectedDevice,
      services,
      operatorEndpointUrl,
      hubTokenInput,
      hubMaxAgeHours,
      hubHardwareGen,
      hubExpectedFp,
    ]
  );

  const primaryHost = PAYRANGE_DOMAIN_SECURITY.hosts[0];
  const primaryDomain = PAYRANGE_DOMAIN_SECURITY.domains[0];

  return (
    <div className="space-y-5">
      {/* Compact Inner Sub-Navigation + Pre-Flight Diagnostic Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-2xl bg-slate-900/80 border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'intelligence', label: 'Device Intelligence (Gemini)', icon: Brain },
            { id: 'api', label: 'Commercial Specs', icon: Globe },
            { id: 'swift', label: 'Native iOS Swift', icon: Terminal },
            { id: 'roadmap', label: 'Integration Roadmap', icon: CheckSquare },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSubTab(item.id as IntegrationSubTab)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => runProtocolDiagnostic()}
          className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 border transition-colors ${
            diagnosticReport?.overallStatus === 'violation'
              ? 'bg-rose-600/20 hover:bg-rose-600/30 border-rose-500/50 text-rose-200'
              : diagnosticReport?.overallStatus === 'warning'
                ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/45 text-amber-200'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-200'
          }`}
        >
          {diagnosticReport?.overallStatus === 'violation' ? (
            <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          )}
          <span>Run GATT &amp; Domain Diagnostic</span>
          {diagnosticReport && (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                diagnosticReport.violationCount > 0
                  ? 'bg-rose-500/30 text-rose-100'
                  : diagnosticReport.warningCount > 0
                    ? 'bg-amber-500/25 text-amber-100'
                    : 'bg-emerald-500/25 text-emerald-100'
              }`}
            >
              {diagnosticReport.violationCount > 0
                ? `${diagnosticReport.violationCount} Violation${diagnosticReport.violationCount === 1 ? '' : 's'}`
                : diagnosticReport.warningCount > 0
                  ? `${diagnosticReport.warningCount} Advisor${diagnosticReport.warningCount === 1 ? 'y' : 'ies'}`
                  : 'Clear'}
            </span>
          )}
        </button>
      </div>

      {/* Pre-Flight Protocol & PAYRANGE_DOMAIN_SECURITY Diagnostic Panel */}
      {diagnosticReport && (
        <section
          aria-label="Pre-Flight GATT and Domain Security Diagnostic"
          className={`p-4 sm:p-5 rounded-3xl border shadow-xl space-y-4 ${
            diagnosticReport.overallStatus === 'violation'
              ? 'bg-rose-950/25 border-rose-500/45'
              : diagnosticReport.overallStatus === 'warning'
                ? 'bg-slate-900/95 border-amber-500/40'
                : 'bg-slate-900/95 border-emerald-500/40'
          }`}
        >
          {/* Verdict Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`p-2.5 rounded-xl flex-shrink-0 ${
                  diagnosticReport.overallStatus === 'violation'
                    ? 'bg-rose-500/20 text-rose-400'
                    : diagnosticReport.overallStatus === 'warning'
                      ? 'bg-amber-500/15 text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-400'
                }`}
              >
                {diagnosticReport.overallStatus === 'violation' ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-white">
                    {diagnosticReport.overallStatus === 'violation'
                      ? 'Protocol Violation Detected — Hold Payload'
                      : diagnosticReport.overallStatus === 'warning'
                        ? 'Pre-Flight Advisories — Review Before Dispatch'
                        : 'All GATT & Domain Security Checks Cleared'}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                      diagnosticReport.source === 'live_ble'
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300'
                    }`}
                  >
                    {diagnosticReport.source === 'live_ble'
                      ? `Live BLE: ${diagnosticReport.deviceName}`
                      : `Reference GATT: ${diagnosticReport.deviceName}`}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {diagnosticReport.summary}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                <span className="px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300">
                  {diagnosticReport.violationCount} Viol
                </span>
                <span className="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  {diagnosticReport.warningCount} Warn
                </span>
                <span className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  {diagnosticReport.passCount} Pass
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDiagnosticReport(null)}
                aria-label="Close diagnostic panel"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Operator Endpoint Target + PAYRANGE_DOMAIN_SECURITY Baseline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded-2xl bg-slate-950/85 border border-slate-800">
            <div className="lg:col-span-7 space-y-1.5">
              <label
                htmlFor="diag-operator-endpoint"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block"
              >
                Target Operator Signing Endpoint (checked vs PAYRANGE_DOMAIN_SECURITY)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="diag-operator-endpoint"
                  type="url"
                  value={operatorEndpointUrl}
                  onChange={(e) => setOperatorEndpointUrl(e.target.value)}
                  placeholder="https://api.payrange.com/operator/v1/sessions"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => runProtocolDiagnostic(operatorEndpointUrl)}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 flex-shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Re-Check</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2 text-slate-400">
                <span className="font-semibold text-slate-300">PAYRANGE_DOMAIN_SECURITY</span>
                <span className="font-mono text-[10px] text-cyan-300">
                  Probe {PAYRANGE_DOMAIN_SECURITY.generated}
                </span>
              </div>
              <p className="font-mono text-[10px] text-slate-300 break-words leading-relaxed">
                {primaryHost.host} · {primaryHost.tls_version} · HSTS {primaryHost.hsts_max_age}s ·
                Cert {primaryHost.cert_expires} · DNSSEC {primaryDomain.dnssec ? 'on' : 'off'} ·
                DMARC {primaryDomain.dmarc_policy}
              </p>
            </div>
          </div>

          {/* Individual Check Results */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {diagnosticReport.checks.map((check) => {
              const isViolation = check.status === 'violation';
              const isWarn = check.status === 'warn';
              return (
                <div
                  key={check.id}
                  className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                    isViolation
                      ? 'bg-rose-950/35 border-rose-500/40'
                      : isWarn
                        ? 'bg-amber-950/20 border-amber-500/35'
                        : 'bg-slate-950/80 border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {isViolation ? (
                        <XCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                      ) : isWarn ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <h3 className="font-bold text-white leading-snug">{check.title}</h3>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          {check.category}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase flex-shrink-0 ${
                        isViolation
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : isWarn
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      }`}
                    >
                      {isViolation ? 'Violation' : isWarn ? 'Advisory' : 'Pass'}
                    </span>
                  </div>

                  <div className="space-y-1 text-[11px] leading-relaxed">
                    <p className="text-slate-200 break-words">
                      <span className="text-slate-400 font-semibold">Observed: </span>
                      <span className="font-mono text-cyan-200 break-words [overflow-wrap:anywhere]">
                        {check.observed}
                      </span>
                    </p>
                    <p className="text-slate-300 break-words">
                      <span className="text-slate-400 font-semibold">Constraint: </span>
                      {check.requirement}
                    </p>
                    <p
                      className={`break-words ${
                        isViolation
                          ? 'text-rose-200'
                          : isWarn
                            ? 'text-amber-200'
                            : 'text-emerald-300/90'
                      }`}
                    >
                      <span className="font-semibold">Action: </span>
                      {check.remediation}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {subTab === 'api' && (
        <div className="space-y-5">
          {/* Commercial Integration Summary Table */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-white">
                    PayRange &amp; BluKey Commercial Integration Specification
                  </h2>
                  <p className="text-xs text-slate-400">
                    REST API gateway, BF03260C Proprietary TLV + HMAC-SHA256 tokens, and BluKey Pulse vs. Plus hardware
                  </p>
                </div>
              </div>
              <span className="self-start sm:self-center px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono">
                REST · TLV · HMAC-SHA256
              </span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/75">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-900/70">
                    <th className="py-2.5 px-3 sm:px-3.5 font-semibold">Feature</th>
                    <th className="py-2.5 px-3 sm:px-3.5 font-semibold">Specification</th>
                    <th className="py-2.5 px-3 sm:px-3.5 font-semibold hidden md:table-cell">Implementation Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {PAYRANGE_COMMERCIAL_SPECS.summaryTable.map((row) => (
                    <tr key={row.feature} className="hover:bg-slate-900/40">
                      <td className="py-2.5 px-3 sm:px-3.5 font-semibold text-white sm:whitespace-nowrap align-top">
                        {row.feature}
                      </td>
                      <td className="py-2.5 px-3 sm:px-3.5 font-mono text-cyan-300 break-words align-top">
                        {row.specification}
                      </td>
                      <td className="py-2.5 px-3 sm:px-3.5 text-slate-300 hidden md:table-cell align-top">
                        {row.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/35 text-xs text-amber-100 leading-relaxed flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Operator Access &amp; Session Nonce Policy:</strong> PayRange&apos;s REST gateway (
                <code className="text-cyan-300 font-mono">https://api.payrange.com</code>) is private to registered operators and partners using an <strong>Operator API Key</strong> or <strong>Bearer Token</strong> from{' '}
                <code className="text-cyan-300 font-mono">manage.payrange.com</code>. Always request a fresh session nonce per transaction (paths such as{' '}
                <code className="text-cyan-300 font-mono">/operator/v1/sessions</code> or{' '}
                <code className="text-cyan-300 font-mono">/kiosk/v1/nonce</code>); treat{' '}
                <code className="text-cyan-300 font-mono">18CDA784</code> as the hardware nonce characteristic / sample ID rather than a static value.
              </div>
            </div>
          </div>

          {/* Two Pillars: Operator REST API + BF03260C Cryptographic Handshake */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Pillar 1: Official PayRange REST API & Operator Portal */}
            <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/15 text-blue-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    1. Operator API / Kiosk Token Gateway
                  </h3>
                  <p className="text-xs text-slate-400">REST (JSON over HTTPS TLSv1.3)</p>
                </div>
              </div>

              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Base Gateway:</strong>{' '}
                    <code className="text-cyan-300 font-mono">{PAYRANGE_COMMERCIAL_SPECS.api.baseEndpoint}</code>{' '}
                    (REST JSON over HTTPS, not gRPC).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Session &amp; Nonce Paths:</strong>{' '}
                    <code className="text-cyan-300 font-mono">/operator/v1/sessions</code> or{' '}
                    <code className="text-cyan-300 font-mono">/kiosk/v1/nonce</code> for fresh session challenges.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Authentication:</strong> Requires an <strong>Operator API Key</strong> or{' '}
                    <strong>Bearer Token</strong> from the PayRange Operator Portal (kept server-side in your operator backend).
                  </span>
                </li>
              </ul>

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="https://manage.payrange.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <span>PayRange MANAGE</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://support.payrange.com/hc/en-us/categories/360006635452-Operator-Support"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <span>Operator Support</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Pillar 2: BF03260C Proprietary TLV + HMAC-SHA256 */}
            <div className="p-5 rounded-3xl bg-slate-900/90 border border-indigo-500/35 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    2. Token Format &amp; Characteristic BF03260C
                  </h3>
                  <p className="text-xs text-indigo-300/90">Proprietary TLV signed with HMAC-SHA256</p>
                </div>
              </div>

              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <KeyRound className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>GATT Characteristic UUIDs:</strong>{' '}
                    <code className="text-cyan-300 font-mono">bf03260c-7205-4c25-af43-93b1c299d159</code> (alt:{' '}
                    <code className="text-cyan-300 font-mono">0000bf03-260c-4c25-af43-93b1c299d159</code>) — writable to submit a vend ticket and readable to check status.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>TLV + HMAC-SHA256 Verification:</strong> The vend payload uses a <strong>Proprietary TLV (Tag-Length-Value)</strong> frame signed with <strong>HMAC-SHA256</strong> using a shared symmetric key (AES-CMAC is used for internal firmware updates).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Live Diagnostics Built In:</strong> Paste an authorized TLV hex frame in <strong>Machines → Step 3</strong> to inspect its Tag-Length-Value structure, or run <strong>Step 4 Gemini AI</strong> to generate a tailored PayRange Support ticket.
                  </span>
                </li>
              </ul>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-cyan-200">
                HTTPS REST (api.payrange.com) → Signed TLV (HMAC-SHA256) → BLE Write BF03260C (&lt;10.56s)
              </div>
            </div>
          </div>

          {/* Hardware Model Matrix: BluKey Pulse vs. BluKey Plus / Select */}
          <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  3. PayRange BluKey Hardware Interfaces: Pulse Relay vs. MDB Level 2/3
                </h3>
                <p className="text-xs text-slate-400">
                  Select the matching BluKey model when saving a machine profile so Support Dossiers specify the exact harness
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PAYRANGE_COMMERCIAL_SPECS.hardwareModels.map((hw) => {
                const isPulse = hw.id === 'blukey_pulse';
                return (
                  <div
                    key={hw.id}
                    className={`p-4 rounded-2xl bg-slate-950/85 border space-y-2.5 ${
                      isPulse ? 'border-cyan-500/35' : 'border-indigo-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-white">{hw.name}</h4>
                        <p className="text-[11px] text-slate-400">{hw.category}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border whitespace-nowrap flex-shrink-0 ${
                          isPulse
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                            : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                        }`}
                      >
                        {isPulse ? 'Dry Contact Relay' : 'MDB Level 2 / 3'}
                      </span>
                    </div>

                    <dl className="grid grid-cols-1 gap-1.5 text-xs">
                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                        <dt className="text-[10px] uppercase text-slate-500 font-semibold">Interface &amp; Protocol</dt>
                        <dd className="text-slate-200 mt-0.5">
                          <strong className="text-white">{hw.interfaceType}</strong> — {hw.communication}
                        </dd>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                        <dt className="text-[10px] uppercase text-slate-500 font-semibold">Level Support &amp; Use Case</dt>
                        <dd className="text-slate-300 mt-0.5">
                          <span className="font-mono text-cyan-300">{hw.levelSupport}</span> · {hw.useCase}
                        </dd>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                        <dt className="text-[10px] uppercase text-slate-500 font-semibold">Wiring Harness</dt>
                        <dd className="text-slate-300 mt-0.5">{hw.connectionSummary}</dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'intelligence' && (
        <DeviceIntelligenceModule
          tokenInput={hubTokenInput}
          onTokenInputChange={setHubTokenInput}
          maxAgeHours={hubMaxAgeHours}
          onMaxAgeHoursChange={setHubMaxAgeHours}
          hardwareGeneration={hubHardwareGen}
          onHardwareGenerationChange={setHubHardwareGen}
          expectedFingerprintHex={hubExpectedFp}
          onExpectedFingerprintHexChange={setHubExpectedFp}
          onRunUnifiedDiagnostic={() => runProtocolDiagnostic()}
        />
      )}
      {subTab === 'swift' && <SwiftCodeViewer />}
      {subTab === 'roadmap' && <RoadmapChecklist />}
    </div>
  );
};
