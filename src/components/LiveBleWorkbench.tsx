import React, { useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  Search,
  RefreshCw,
  Unplug,
  Bell,
  BellOff,
  Send,
  Download,
  Trash2,
  Terminal,
  Layers,
  AlertCircle,
} from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';
import {
  hexToUint8Array,
  utf8ToUint8Array,
  LiveGattCharacteristic,
} from '../services/webBluetoothService';
import { getRssiMetrics } from '../utils/rssiUtils';
import { SignalBars } from './RssiSignalVisuals';
import { BlePlatformBanner } from './BlePlatformBanner';
import { laundryAudio } from '../utils/audioChimes';

interface LiveBleWorkbenchProps {
  onOpenSwiftTab?: () => void;
}

export const LiveBleWorkbench: React.FC<LiveBleWorkbenchProps> = ({ onOpenSwiftTab }) => {
  const {
    env,
    connectedDevice,
    services,
    activityLogs,
    isScanning,
    isConnecting,
    scanForDevice,
    connectDevice,
    disconnectDevice,
    readCharacteristic,
    writeCharacteristic,
    toggleNotifications,
    clearLogs,
  } = useBluetooth();

  const [writeTargetKey, setWriteTargetKey] = useState<string | null>(null);
  const [writeInput, setWriteInput] = useState<string>('');
  const [writeFormat, setWriteFormat] = useState<'hex' | 'utf8'>('hex');
  const [writeWithResponse, setWriteWithResponse] = useState<boolean>(true);
  const [writeStatus, setWriteStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyCharKey, setBusyCharKey] = useState<string | null>(null);

  const handleScanAndConnect = async () => {
    laundryAudio.playClick();
    const dev = await scanForDevice('all');
    if (dev) {
      await connectDevice(dev.id);
    }
  };

  const handleRead = async (svcUuid: string, charUuid: string) => {
    const key = `${svcUuid}::${charUuid}`;
    setBusyCharKey(key);
    await readCharacteristic(svcUuid, charUuid);
    setBusyCharKey(null);
  };

  const handleToggleNotify = async (svcUuid: string, charUuid: string) => {
    const key = `${svcUuid}::${charUuid}`;
    setBusyCharKey(key);
    await toggleNotifications(svcUuid, charUuid);
    setBusyCharKey(null);
  };

  const handleSendWrite = async (ch: LiveGattCharacteristic) => {
    setWriteStatus(null);
    const key = `${ch.serviceUuid}::${ch.uuid}`;
    try {
      const payload =
        writeFormat === 'hex' ? hexToUint8Array(writeInput) : utf8ToUint8Array(writeInput);
      if (payload.byteLength === 0) {
        setWriteStatus({ ok: false, text: 'Enter at least 1 byte to write.' });
        return;
      }
      setBusyCharKey(key);
      const res = await writeCharacteristic(ch.serviceUuid, ch.uuid, payload, writeWithResponse);
      setBusyCharKey(null);
      if (res.ok) {
        setWriteStatus({ ok: true, text: `Wrote ${payload.byteLength} byte(s) successfully.` });
      } else {
        setWriteStatus({ ok: false, text: res.error || 'Write rejected by peripheral.' });
      }
    } catch (err: any) {
      setBusyCharKey(null);
      setWriteStatus({ ok: false, text: err?.message || 'Invalid payload format.' });
    }
  };

  const rssiMetrics =
    connectedDevice && connectedDevice.rssi !== null
      ? getRssiMetrics(connectedDevice.rssi, connectedDevice.txPower)
      : null;

  const logBadgeColor = (type: string) => {
    switch (type) {
      case 'connect':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      case 'scan':
        return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'read':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
      case 'write':
        return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';
      case 'notify':
        return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
      case 'rssi':
        return 'bg-teal-500/20 text-teal-300 border-teal-500/30';
      case 'error':
      case 'disconnect':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      <BlePlatformBanner onOpenSwiftTab={onOpenSwiftTab} />

      {/* Top Live Connection Bar */}
      <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className={`h-11 w-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${
              connectedDevice
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
            }`}
          >
            {connectedDevice ? (
              <BluetoothConnected className="w-5 h-5" />
            ) : (
              <Bluetooth className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white">
              Live BLE GATT Workbench
            </h2>
            <p className="text-xs text-slate-400">
              {connectedDevice
                ? `Connected to ${connectedDevice.name} (${connectedDevice.macAddress || connectedDevice.id}) • ${services.length} live service(s)`
                : 'Direct hardware GATT explorer for reading, writing, and subscribing to real Bluetooth peripherals.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {connectedDevice && (
            <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2 text-xs">
              <SignalBars rssi={connectedDevice.rssi} txPower={connectedDevice.txPower} compact />
              <span className="font-mono text-slate-300">
                {rssiMetrics ? `${rssiMetrics.rssi} dBm` : 'RSSI --'}
              </span>
            </div>
          )}

          {connectedDevice ? (
            <button
              onClick={disconnectDevice}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-rose-950/70 hover:text-rose-200 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Unplug className="w-4 h-4" />
              <span>Disconnect</span>
            </button>
          ) : (
            <button
              onClick={handleScanAndConnect}
              disabled={isScanning || isConnecting || !env.hasWebBluetooth}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg shadow-blue-600/20 disabled:opacity-50"
            >
              {isScanning || isConnecting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>
                {isScanning
                  ? 'Scanning...'
                  : isConnecting
                  ? 'Connecting...'
                  : 'Scan & Connect Real BLE Device'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split View: GATT Explorer + Live Activity Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Discovered GATT Services & Characteristics */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>Discovered Hardware GATT Services ({services.length})</span>
            </h3>
          </div>

          {!connectedDevice ? (
            <div className="p-8 rounded-3xl bg-slate-900/70 border border-dashed border-slate-800 text-center space-y-2.5">
              <Bluetooth className="w-9 h-9 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-200">No Real Bluetooth Device Connected</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Click <strong>Scan &amp; Connect Real BLE Device</strong> above to pair with a live Bluetooth peripheral on Android Chrome, iOS Bluefy, or Desktop Chrome/Edge and inspect its real GATT table.
              </p>
            </div>
          ) : services.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-amber-200 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span>
                Connected to <strong>{connectedDevice.name}</strong>, but the browser did not receive any permitted primary services. Ensure the service UUID is included in optionalServices or supported by the peripheral.
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              {services.map((svc) => (
                <div
                  key={svc.uuid}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                    <div>
                      <h4 className="text-sm font-bold text-white">{svc.label}</h4>
                      <p className="text-[11px] font-mono text-cyan-400/90 break-all">{svc.uuid}</p>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400">
                      {svc.characteristics.length} char(s)
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {svc.characteristics.map((ch) => {
                      const charKey = `${svc.uuid}::${ch.uuid}`;
                      const isBusy = busyCharKey === charKey;
                      const isWriteOpen = writeTargetKey === charKey;
                      const canWrite = ch.properties.write || ch.properties.writeWithoutResponse;
                      const canNotify = ch.properties.notify || ch.properties.indicate;

                      return (
                        <div
                          key={ch.uuid}
                          className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800/90 space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-100">{ch.label}</p>
                              <p className="text-[10px] font-mono text-slate-400 break-all">
                                {ch.uuid}
                              </p>
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {ch.properties.read && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                    READ
                                  </span>
                                )}
                                {ch.properties.write && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                    WRITE
                                  </span>
                                )}
                                {ch.properties.writeWithoutResponse && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                    WRITE_NO_RESP
                                  </span>
                                )}
                                {canNotify && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                    {ch.properties.notify ? 'NOTIFY' : 'INDICATE'}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                              {ch.properties.read && (
                                <button
                                  onClick={() => handleRead(svc.uuid, ch.uuid)}
                                  disabled={isBusy}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold flex items-center gap-1"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Read</span>
                                </button>
                              )}
                              {canNotify && (
                                <button
                                  onClick={() => handleToggleNotify(svc.uuid, ch.uuid)}
                                  disabled={isBusy}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                                    ch.isNotifying
                                      ? 'bg-purple-600 text-white'
                                      : 'bg-slate-800 hover:bg-slate-700 text-purple-300'
                                  }`}
                                >
                                  {ch.isNotifying ? (
                                    <BellOff className="w-3 h-3" />
                                  ) : (
                                    <Bell className="w-3 h-3" />
                                  )}
                                  <span>{ch.isNotifying ? 'Stop' : 'Notify'}</span>
                                </button>
                              )}
                              {canWrite && (
                                <button
                                  onClick={() => {
                                    setWriteStatus(null);
                                    setWriteTargetKey(isWriteOpen ? null : charKey);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                                    isWriteOpen
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-800 hover:bg-slate-700 text-indigo-300'
                                  }`}
                                >
                                  <Send className="w-3 h-3" />
                                  <span>Write</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Latest Value Readout */}
                          {(ch.valueHex || ch.valueUtf8) && (
                            <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono space-y-1">
                              <div className="flex items-center justify-between text-slate-400">
                                <span>Value ({ch.byteLength} bytes)</span>
                                {ch.lastUpdatedAt && <span>{ch.lastUpdatedAt}</span>}
                              </div>
                              {ch.valueHex && (
                                <p className="text-emerald-300 break-all">HEX: 0x{ch.valueHex}</p>
                              )}
                              {ch.valueUtf8 && (
                                <p className="text-slate-200 break-all">UTF-8: &quot;{ch.valueUtf8}&quot;</p>
                              )}
                            </div>
                          )}

                          {/* Inline Write Drawer */}
                          {isWriteOpen && (
                            <div className="p-3 rounded-xl bg-slate-900 border border-indigo-500/40 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => setWriteFormat('hex')}
                                    className={`px-2 py-1 rounded font-semibold ${
                                      writeFormat === 'hex'
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-950 text-slate-400'
                                    }`}
                                  >
                                    Hex Bytes
                                  </button>
                                  <button
                                    onClick={() => setWriteFormat('utf8')}
                                    className={`px-2 py-1 rounded font-semibold ${
                                      writeFormat === 'utf8'
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-950 text-slate-400'
                                    }`}
                                  >
                                    UTF-8 Text
                                  </button>
                                </div>
                                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={writeWithResponse}
                                    onChange={(e) => setWriteWithResponse(e.target.checked)}
                                    className="rounded border-slate-700 bg-slate-950 text-indigo-500"
                                  />
                                  <span>Write With Response</span>
                                </label>
                              </div>

                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={writeInput}
                                  onChange={(e) => setWriteInput(e.target.value)}
                                  placeholder={
                                    writeFormat === 'hex'
                                      ? 'e.g. 0102A5FF'
                                      : 'e.g. AT+INFO'
                                  }
                                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                                />
                                <button
                                  onClick={() => handleSendWrite(ch)}
                                  disabled={isBusy}
                                  className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>Send</span>
                                </button>
                              </div>

                              {writeStatus && (
                                <p
                                  className={`text-[11px] ${
                                    writeStatus.ok ? 'text-emerald-300' : 'text-rose-300'
                                  }`}
                                >
                                  {writeStatus.text}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live BLE Activity Console */}
        <div className="lg:col-span-5">
          <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-lg flex flex-col h-[560px]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <span>Real-Time BLE Event Log ({activityLogs.length})</span>
              </h3>
              {activityLogs.length > 0 && (
                <button
                  onClick={clearLogs}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-xs flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto pt-3 space-y-2 pr-1 font-mono text-[11px]">
              {activityLogs.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-500 text-center px-4">
                  Live Bluetooth scan, connection, RSSI, read, write, and notification events will stream here in real time.
                </div>
              ) : (
                activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] uppercase font-bold border ${logBadgeColor(
                          log.type
                        )}`}
                      >
                        {log.type}
                      </span>
                      <span className="text-slate-500 text-[10px]">{log.timestamp}</span>
                    </div>
                    <p className="text-slate-200 font-sans text-xs">{log.message}</p>
                    {log.detail && (
                      <p className="text-cyan-300/90 break-all text-[11px]">{log.detail}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
