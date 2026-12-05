import React, { useMemo, useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Trash2,
  FlaskConical,
  Binary,
  Clock,
  Cpu,
  Fingerprint,
} from 'lucide-react';
import {
  PAYRANGE_TOKEN_BYTE_LENGTH,
  parseAndValidateToken168,
  buildStructuralSampleToken168Hex,
  type ParsedToken168Result,
  type TokenHardwareGeneration,
  type TokenReplayWindowHours,
} from '../data/payrangeToken168';
import { parseTlvFrameHex } from '../data/payrangeCommercialSpecs';

interface Token168InspectorProps {
  tokenInput: string;
  onTokenInputChange: (val: string) => void;
  maxAgeHours: TokenReplayWindowHours;
  onMaxAgeHoursChange: (hrs: TokenReplayWindowHours) => void;
  hardwareGeneration: TokenHardwareGeneration;
  onHardwareGenerationChange: (gen: TokenHardwareGeneration) => void;
  expectedFingerprintHex: string;
  onExpectedFingerprintHexChange: (fp: string) => void;
  defaultDeviceFingerprint?: string | null;
  title?: string;
  compact?: boolean;
  onParsedChange?: (parsed: ParsedToken168Result | null) => void;
}

export const Token168Inspector: React.FC<Token168InspectorProps> = ({
  tokenInput,
  onTokenInputChange,
  maxAgeHours,
  onMaxAgeHoursChange,
  hardwareGeneration,
  onHardwareGenerationChange,
  expectedFingerprintHex,
  onExpectedFingerprintHexChange,
  defaultDeviceFingerprint,
  title = '168-Byte BF03260C Protocol Inspector & Replay Guard',
  compact = false,
  onParsedChange,
}) => {
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => {
    if (!tokenInput.trim()) return null;
    return parseAndValidateToken168(tokenInput, {
      maxAgeHours,
      hardwareGeneration,
      expectedFingerprintHex: expectedFingerprintHex || defaultDeviceFingerprint || null,
    });
  }, [tokenInput, maxAgeHours, hardwareGeneration, expectedFingerprintHex, defaultDeviceFingerprint]);

  const legacyTlv = useMemo(() => {
    if (!tokenInput.trim() || (parsed && parsed.isExact168Bytes)) return null;
    const tlv = parseTlvFrameHex(tokenInput);
    return tlv.valid && tlv.fields.length > 0 ? tlv : null;
  }, [tokenInput, parsed]);

  useEffect(() => {
    onParsedChange?.(parsed);
  }, [parsed, onParsedChange]);

  const handleCopyHex = async () => {
    const text = parsed?.normalizedHex || tokenInput.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleLoadSample = () => {
    const sample = buildStructuralSampleToken168Hex({
      fingerprintHex: expectedFingerprintHex || defaultDeviceFingerprint || '483B00FEFFE8797C',
      balanceFlag: hardwareGeneration === 'gen1' ? '00' : '01',
    });
    onTokenInputChange(sample);
  };

  const byteCount = parsed?.byteLength ?? 0;

  return (
    <div
      className={`${
        compact ? 'p-3.5 sm:p-4 rounded-2xl' : 'p-4 sm:p-5 rounded-3xl'
      } bg-slate-950/90 border border-slate-800 space-y-3.5`}
    >
      {/* Top Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-400 flex-shrink-0">
            <Binary className="w-4 h-4" />
          </div>
          <h3 className="text-xs sm:text-sm font-extrabold text-white leading-snug">
            {title}
          </h3>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
              !parsed
                ? 'bg-slate-900 border-slate-700 text-slate-400'
                : parsed.isExact168Bytes
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            {byteCount} / {PAYRANGE_TOKEN_BYTE_LENGTH} bytes
          </span>
          {parsed?.inputFormat === 'base64' && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-indigo-500/15 border border-indigo-500/35 text-indigo-300">
              Base64 → Hex
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleLoadSample}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-cyan-300 flex items-center gap-1 transition-colors"
            title="Loads a clearly unsigned 168-byte structural sample for byte-offset testing"
          >
            <FlaskConical className="w-3 h-3" />
            <span>Load Sample</span>
          </button>
          {tokenInput.trim() && (
            <>
              <button
                type="button"
                onClick={handleCopyHex}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 transition-colors"
              >
                {copied ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-cyan-400" />
                )}
                <span>{copied ? 'Copied' : 'Copy Hex'}</span>
              </button>
              <button
                type="button"
                onClick={() => onTokenInputChange('')}
                className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-400 hover:text-rose-300 flex items-center gap-1 transition-colors"
                aria-label="Clear token input"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Token Input Textarea */}
      <div className="space-y-1.5">
        <textarea
          rows={compact ? 2 : 3}
          value={tokenInput}
          onChange={(e) => onTokenInputChange(e.target.value)}
          placeholder="Paste authorized 168-byte Hex (336 chars) or Base64 session token from PayRange Operator API..."
          aria-label="168-byte BF03260C session token hex or Base64 input"
          className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-[11px] font-mono text-cyan-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 break-all"
        />
      </div>

      {/* Pre-Flight Policy Controls */}
      <div
        className={`grid grid-cols-1 gap-2.5 text-[11px] ${
          compact ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
        }`}
      >
        <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1">
            <Clock className="w-3 h-3 text-cyan-400 flex-shrink-0" />
            <span>Replay Window</span>
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {([24, 48] as TokenReplayWindowHours[]).map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => onMaxAgeHoursChange(hrs)}
                className={`py-1 px-1.5 rounded-lg font-mono font-bold border whitespace-nowrap transition-colors ${
                  maxAgeHours === hrs
                    ? 'bg-cyan-500/20 border-cyan-500/45 text-cyan-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {hrs}h Max
              </button>
            ))}
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1">
            <Cpu className="w-3 h-3 text-indigo-400 flex-shrink-0" />
            <span>Hardware Mode</span>
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'gen2', label: 'Gen2 (0x01)' },
                { id: 'gen1', label: 'Gen1 (0x00)' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onHardwareGenerationChange(mode.id)}
                className={`py-1 px-1.5 rounded-lg font-mono font-bold border whitespace-nowrap transition-colors ${
                  hardwareGeneration === mode.id
                    ? 'bg-indigo-500/20 border-indigo-500/45 text-indigo-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5 ${
            compact ? 'sm:col-span-2' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1">
              <Fingerprint className="w-3 h-3 text-emerald-400 flex-shrink-0" />
              <span>Target Fingerprint</span>
            </span>
            {defaultDeviceFingerprint &&
              expectedFingerprintHex.toUpperCase() !== defaultDeviceFingerprint.toUpperCase() && (
                <button
                  type="button"
                  onClick={() => onExpectedFingerprintHexChange(defaultDeviceFingerprint)}
                  className="text-[10px] font-semibold text-cyan-300 hover:text-cyan-200 whitespace-nowrap flex-shrink-0"
                >
                  Sync BluKey
                </button>
              )}
          </div>
          <input
            type="text"
            value={expectedFingerprintHex}
            onChange={(e) => onExpectedFingerprintHexChange(e.target.value.toUpperCase())}
            placeholder={defaultDeviceFingerprint || '4AE75705B9F9420E'}
            aria-label="Expected 8-byte BluKey machine fingerprint hex"
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-[11px] text-cyan-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* Legacy TLV Auto-Detection Banner (for shorter TLV frames) */}
      {legacyTlv && (
        <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/35 text-[11px] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-indigo-200">
              Compact TLV Frame Detected ({legacyTlv.totalBytes} bytes · {legacyTlv.fields.length} fields)
            </span>
            <span className="font-mono text-[10px] text-indigo-300">TLV Fallback View</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {legacyTlv.fields.slice(0, 6).map((f, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] text-cyan-200"
              >
                T:{f.tagHex} L:{f.length} V:{f.valueHex.slice(0, 10)}
                {f.valueHex.length > 10 ? '…' : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Parsed 168-Byte Verdict, Offset Map & Checks */}
      {parsed && (
        <div className="space-y-3">
          {/* Verdict Banner */}
          <div
            className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              parsed.overallStatus === 'violation'
                ? 'bg-rose-950/35 border-rose-500/45 text-rose-100'
                : parsed.overallStatus === 'warning'
                  ? 'bg-amber-950/25 border-amber-500/40 text-amber-100'
                  : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {parsed.overallStatus === 'violation' ? (
                <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
              ) : parsed.overallStatus === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              )}
              <span className="font-bold text-white">
                {parsed.overallStatus === 'violation'
                  ? 'Pre-Flight Blocked — Protocol Violations Active'
                  : parsed.overallStatus === 'warning'
                    ? '168-Byte Frame Valid with Advisories'
                    : '168-Byte Frame Verified — Cleared for BF03260C'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono">
              <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/35 text-rose-200">
                {parsed.violationCount} Viol
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/35 text-amber-200">
                {parsed.warningCount} Warn
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/35 text-emerald-200">
                {parsed.passCount} Pass
              </span>
            </div>
          </div>

          {/* 6-Segment Byte-Offset Map: Stacked Cards on Mobile, Crisp Table on Tablet/Desktop */}
          <div className="sm:hidden space-y-2">
            {parsed.segments.map((seg) => (
              <div
                key={`m-${seg.id}`}
                className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                  seg.status === 'violation'
                    ? 'bg-rose-950/25 border-rose-500/35'
                    : seg.status === 'warn'
                      ? 'bg-amber-950/20 border-amber-500/35'
                      : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[10px] font-bold text-cyan-300">
                      Bytes {seg.byteRange}
                    </span>
                    <span className="font-semibold text-white text-[11px]">{seg.label}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 flex-shrink-0">
                    {seg.byteLength}B
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 break-words">{seg.decodedSummary}</p>
                <code className="block font-mono text-[10px] text-cyan-200 bg-slate-950 px-2 py-1.5 rounded-lg border border-slate-800 break-words [overflow-wrap:anywhere]">
                  {seg.hexValue.length > 64
                    ? `${seg.hexValue.slice(0, 48)}…${seg.hexValue.slice(-16)}`
                    : seg.hexValue}
                </code>
              </div>
            ))}
          </div>

          <div className="hidden sm:block overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 bg-slate-900/90">
                  <th className="py-2 px-3 font-semibold">Bytes</th>
                  <th className="py-2 px-3 font-semibold">Segment</th>
                  <th className="py-2 px-3 font-semibold">Decoded Summary</th>
                  <th className="py-2 px-3 font-semibold">Hex Slice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {parsed.segments.map((seg) => (
                  <tr
                    key={seg.id}
                    className={
                      seg.status === 'violation'
                        ? 'bg-rose-950/20'
                        : seg.status === 'warn'
                          ? 'bg-amber-950/15'
                          : 'hover:bg-slate-900/40'
                    }
                  >
                    <td className="py-2 px-3 font-mono font-bold text-cyan-300 whitespace-nowrap align-top">
                      {seg.byteRange}
                      <span className="block text-[10px] font-normal text-slate-500">
                        {seg.byteLength}B
                      </span>
                    </td>
                    <td className="py-2 px-3 font-semibold text-white align-top">{seg.label}</td>
                    <td className="py-2 px-3 text-slate-300 align-top break-words">
                      <span
                        className={
                          seg.status === 'violation'
                            ? 'text-rose-200'
                            : seg.status === 'warn'
                              ? 'text-amber-200'
                              : 'text-emerald-300'
                        }
                      >
                        {seg.decodedSummary}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-cyan-200 align-top max-w-[210px] break-words [overflow-wrap:anywhere]">
                      {seg.hexValue.length > 48
                        ? `${seg.hexValue.slice(0, 32)}…${seg.hexValue.slice(-12)}`
                        : seg.hexValue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pre-Flight Checks Grid */}
          <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-2`}>
            {parsed.checks.map((chk) => {
              const isViol = chk.status === 'violation';
              const isWarn = chk.status === 'warn';
              return (
                <div
                  key={chk.id}
                  className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                    isViol
                      ? 'bg-rose-950/30 border-rose-500/40'
                      : isWarn
                        ? 'bg-amber-950/20 border-amber-500/35'
                        : 'bg-slate-900/75 border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isViol ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                      ) : isWarn ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      )}
                      <span className="font-bold text-white truncate">{chk.title}</span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase flex-shrink-0 ${
                        isViol
                          ? 'bg-rose-500/20 text-rose-300'
                          : isWarn
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {isViol ? 'Violation' : isWarn ? 'Advisory' : 'Pass'}
                    </span>
                  </div>
                  <p className="text-slate-300 font-mono break-words [overflow-wrap:anywhere]">
                    {chk.observed}
                  </p>
                  {(isViol || isWarn) && (
                    <p
                      className={`break-words ${isViol ? 'text-rose-200' : 'text-amber-200'}`}
                    >
                      {chk.remediation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
