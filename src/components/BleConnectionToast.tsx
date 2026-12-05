import React from 'react';
import { 
  BluetoothOff, 
  RefreshCw, 
  AlertTriangle, 
  X, 
  CheckCircle2, 
  Radio, 
  ShieldAlert,
  WifiOff
} from 'lucide-react';

export interface BleDisconnectInfo {
  visible: boolean;
  reason: string;
  timestamp: string;
  deviceMac?: string;
  deviceName?: string;
  isAutomaticDrop?: boolean;
}

interface BleConnectionToastProps {
  disconnectInfo: BleDisconnectInfo | null;
  isReconnecting: boolean;
  reconnectSuccess: boolean;
  onReconnect: () => void;
  onDismiss: () => void;
}

export const BleConnectionToast: React.FC<BleConnectionToastProps> = ({
  disconnectInfo,
  isReconnecting,
  reconnectSuccess,
  onReconnect,
  onDismiss,
}) => {
  // If reconnected successfully, display a friendly confirmation toast
  if (reconnectSuccess) {
    return (
      <div className="fixed top-20 inset-x-4 sm:inset-x-auto sm:right-6 sm:w-96 z-50 animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto">
        <div className="p-4 rounded-2xl bg-emerald-950/95 border border-emerald-500/50 shadow-2xl shadow-emerald-950/60 backdrop-blur-md flex items-center justify-between gap-3 text-emerald-100">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 flex-shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Reconnected to BluKey</h4>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                BLE channel restored. Ready to send machine commands.
              </p>
            </div>
          </div>
          <button
            onClick={onDismiss}
            className="p-1 text-emerald-400/80 hover:text-white rounded-lg transition-colors"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // If not disconnected, don't render
  if (!disconnectInfo || !disconnectInfo.visible) {
    return null;
  }

  return (
    <div className="fixed top-20 inset-x-4 sm:inset-x-auto sm:right-6 sm:w-[420px] z-50 animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto">
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/95 border-2 border-rose-500/60 shadow-2xl shadow-rose-950/60 backdrop-blur-md relative overflow-hidden">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-start gap-3.5 relative z-10">
          {/* Animated Warning Icon */}
          <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex-shrink-0 animate-pulse mt-0.5">
            <BluetoothOff className="w-5 h-5" />
          </div>

          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                  Bluetooth Connection Lost
                </h4>
              </div>

              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400">
                {disconnectInfo.timestamp}
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {disconnectInfo.reason || 'The BluKey connection was unexpectedly dropped (signal loss or 10.56s idle watchdog timeout).'}
            </p>

            <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1">
                <Radio className="w-3 h-3 text-cyan-400" />
                Target:{' '}
                <strong className="text-cyan-300 font-semibold">
                  {disconnectInfo.deviceName ? `${disconnectInfo.deviceName} (${disconnectInfo.deviceMac || 'BLE'})` : disconnectInfo.deviceMac || 'Bluetooth Device'}
                </strong>
              </span>
            </div>

            {/* Action Bar */}
            <div className="pt-2.5 flex items-center gap-2.5">
              <button
                onClick={onReconnect}
                disabled={isReconnecting}
                className="flex-1 py-2 px-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-xs shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReconnecting ? 'animate-spin' : ''}`} />
                <span>{isReconnecting ? 'Reconnecting to BluKey...' : 'Reconnect Immediately'}</span>
              </button>

              <button
                onClick={onDismiss}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>

          {/* Close X button */}
          <button
            onClick={onDismiss}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors flex-shrink-0"
            title="Close Alert"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
