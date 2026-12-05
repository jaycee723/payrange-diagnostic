import React, { useState } from 'react';
import {
  Smartphone,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Bluetooth,
  Info,
  Terminal,
  RefreshCw,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';

interface BlePlatformBannerProps {
  onOpenSwiftTab?: () => void;
}

export const BlePlatformBanner: React.FC<BlePlatformBannerProps> = ({ onOpenSwiftTab }) => {
  const { env, errorMessage, clearError, recheckBleEnvironment } = useBluetooth();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [recheckMessage, setRecheckMessage] = useState<string | null>(null);

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const copyAppUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const handleRecheck = () => {
    const next = recheckBleEnvironment();
    if (next.hasWebBluetooth) {
      setRecheckMessage(
        next.isBeacio
          ? 'Beacio Safari extension detected! You can scan real Bluetooth devices now.'
          : 'Web Bluetooth is active and ready.'
      );
    } else {
      setRecheckMessage(
        'Beacio is not yet active on this tab. Tap the Safari address bar menu (puzzle / aA) → Manage Extensions → turn Beacio ON → Allow on this site, then refresh.'
      );
    }
  };

  return (
    <div className="space-y-3">
      {/* Beacio Safari Active Status Bar */}
      {env.isBeacio && env.hasWebBluetooth && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-950/35 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-100">
          <div className="flex items-start sm:items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong className="text-white">Beacio Safari Bluetooth Extension Active</strong> — Native iOS CoreBluetooth bridge is ready directly inside Safari.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold text-[11px]">
              navigator.bluetooth
            </span>
            {env.hasRequestLEScan && (
              <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-semibold text-[11px]">
                Live RSSI Radar
              </span>
            )}
            {env.hasBeacioBackgroundSync && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-semibold text-[11px] flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Background Sync
              </span>
            )}
          </div>
        </div>
      )}

      {/* iOS Safari Beacio Setup / Non-WebBLE Browser Guidance */}
      {!env.hasWebBluetooth && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-amber-100 space-y-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 flex-shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {env.isIOS
                    ? 'Enable Beacio in Safari for iPhone / iPad Bluetooth'
                    : `Bluetooth Unavailable in ${env.browserLabel}`}
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/80 border border-amber-500/30 text-amber-300">
                  Detected: {env.browserLabel}
                </span>
              </div>

              {env.isIOS ? (
                <>
                  <p className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
                    Using <strong>Beacio for Safari</strong>? This app natively integrates with Beacio&apos;s <code className="font-mono text-amber-200">navigator.bluetooth</code> &amp; <code className="font-mono text-amber-200">navigator.beacio</code> APIs. Activate Beacio for this website in Safari:
                  </p>
                  <ol className="text-xs text-amber-100/95 space-y-1.5 list-decimal list-inside pt-0.5">
                    <li>
                      Open this link directly in <strong>Safari</strong> (if you are in another browser or preview frame, tap <strong>Copy App Link</strong> below).
                    </li>
                    <li>
                      In Safari, tap the <strong>page menu / puzzle icon</strong> in the address bar → <strong>Manage Extensions</strong> (or open <strong>iOS Settings → Apps → Safari → Extensions → Beacio</strong>).
                    </li>
                    <li>
                      Switch <strong>Beacio ON</strong> and set permission to <strong>Allow</strong> for this website, then tap <strong>Re-check Beacio</strong> below.
                    </li>
                  </ol>
                  <p className="text-[11px] text-amber-200/75">
                    Alternative iOS options: Bluefy – Web BLE Browser or building the native iOS Swift CoreBluetooth code.
                  </p>
                </>
              ) : (
                <p className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
                  This browser does not expose the Web Bluetooth API (<code className="font-mono text-amber-200">navigator.bluetooth</code>). Open this app in <strong>Safari with the Beacio extension</strong> (iOS/iPadOS), or in <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or <strong>Samsung Internet</strong> (Android/Desktop) over HTTPS.
                </p>
              )}

              {recheckMessage && (
                <p className="text-xs px-3 py-2 rounded-xl bg-slate-950/70 border border-amber-500/30 text-amber-200">
                  {recheckMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  onClick={handleRecheck}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Re-check Beacio / Bluetooth</span>
                </button>

                <button
                  onClick={copyAppUrl}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'App Link Copied!' : 'Copy App Link for Safari / Chrome'}</span>
                </button>

                {onOpenSwiftTab && env.isIOS && (
                  <button
                    onClick={onOpenSwiftTab}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Native iOS Swift Code</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Preview Iframe Notice */}
      {env.isInIframe && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-blue-950/35 border border-blue-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-100">
          <div className="flex items-start sm:items-center gap-2.5">
            <Info className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Running inside an embedded preview frame:</strong> Safari + Beacio and Chrome require a top-level tab for Bluetooth permissions. Open this app in its own standalone tab if the Bluetooth picker is blocked.
            </span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Standalone Tab</span>
            </a>
            <button
              onClick={copyAppUrl}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Bluetooth Adapter Off Warning */}
      {env.hasWebBluetooth && env.adapterAvailable === false && (
        <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/40 flex items-center gap-2.5 text-xs text-rose-200">
          <Bluetooth className="w-4 h-4 text-rose-400 flex-shrink-0" />
          <span>
            <strong>No active Bluetooth radio detected.</strong> Please turn on Bluetooth in your iPhone, Android, or computer settings and allow Bluetooth permissions.
          </span>
        </div>
      )}

      {/* Runtime BLE Error Banner */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-950/50 border border-rose-500/50 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-semibold text-white">Bluetooth Action Could Not Complete</p>
              <p className="text-rose-200/90 text-xs leading-relaxed">{errorMessage}</p>
            </div>
          </div>
          <button
            onClick={clearError}
            className="px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-slate-300 text-xs font-semibold flex-shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
