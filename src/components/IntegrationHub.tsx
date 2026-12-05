import React, { useState } from 'react';
import {
  Globe,
  Terminal,
  CheckSquare,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Building2,
  KeyRound,
  Sparkles,
  Cpu,
  Layers,
  Lock,
} from 'lucide-react';
import { SwiftCodeViewer } from './SwiftCodeViewer';
import { RoadmapChecklist } from './RoadmapChecklist';
import { PAYRANGE_COMMERCIAL_SPECS } from '../data/payrangeCommercialSpecs';

type IntegrationSubTab = 'api' | 'swift' | 'roadmap';

export const IntegrationHub: React.FC = () => {
  const [subTab, setSubTab] = useState<IntegrationSubTab>('api');

  return (
    <div className="space-y-5">
      {/* Compact Inner Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-2xl bg-slate-900/80 border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'api', label: 'PayRange & BluKey Commercial Specs', icon: Globe },
            { id: 'swift', label: 'Native iOS Swift Code', icon: Terminal },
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
      </div>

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

      {subTab === 'swift' && <SwiftCodeViewer />}
      {subTab === 'roadmap' && <RoadmapChecklist />}
    </div>
  );
};
