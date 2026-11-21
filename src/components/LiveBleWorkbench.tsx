import React, { useState, useEffect } from 'react';
import { Bluetooth, Play, RefreshCw, Radio, CheckCircle, AlertTriangle, ShieldCheck, Zap, Disc, Clock } from 'lucide-react';
import { BLUKEY_METADATA } from '../data/blukeyGattDatabase';
import { BleConnectionToast, BleDisconnectInfo } from './BleConnectionToast';

export const LiveBleWorkbench: React.FC = () => {
  // Mode: Simulator vs Web Bluetooth
  const [mode, setMode] = useState<'simulator' | 'webble'>('simulator');
  
  // Simulator State
  const [simConnected, setSimConnected] = useState<boolean>(false);
  const [simWatchdogSeconds, setSimWatchdogSeconds] = useState<number>(10.0);
  const [simWatchdogActive, setSimWatchdogActive] = useState<boolean>(false);
  const [simWatchdogExpired, setSimWatchdogExpired] = useState<boolean>(false);
  const [simMachineStatus, setSimMachineStatus] = useState<'ready' | 'authenticating' | 'running' | 'complete'>('ready');
  const [simSelectedCycle, setSimSelectedCycle] = useState<string>('0x0218');
  const [simCycleTimeRemaining, setSimCycleTimeRemaining] = useState<number>(30); // seconds for demo
  const [simNonce, setSimNonce] = useState<string>('0000000000000000000000000000000000000000');
  const [simTicketSigned, setSimTicketSigned] = useState<boolean>(false);
  const [simLogs, setSimLogs] = useState<string[]>([
    'Simulator ready. Click "Connect to Virtual BluKey" to test the 10-second watchdog handshake.',
  ]);

  // Automated Disconnection Toast State
  const [disconnectToast, setDisconnectToast] = useState<BleDisconnectInfo | null>(null);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [reconnectSuccess, setReconnectSuccess] = useState<boolean>(false);

  // Web Bluetooth state
  const [webBleSupported, setWebBleSupported] = useState<boolean>(false);
  const [webBleDevice, setWebBleDevice] = useState<any>(null);
  const [webBleStatus, setWebBleStatus] = useState<string>('Ready to scan');

  useEffect(() => {
    if (typeof navigator !== 'undefined' && (navigator as any).bluetooth) {
      setWebBleSupported(true);
    }
  }, []);

  // Simulator Watchdog Timer Countdown
  useEffect(() => {
    let interval: any = null;
    if (simConnected && simWatchdogActive && simWatchdogSeconds > 0) {
      interval = setInterval(() => {
        setSimWatchdogSeconds((prev) => {
          if (prev <= 0.1) {
            clearInterval(interval);
            setSimWatchdogActive(false);
            setSimWatchdogExpired(true);
            setSimConnected(false);
            addSimLog('❌ CBError [6] — Connection Timeout! Watchdog expired after 10.0s without verified vend ticket.');
            setDisconnectToast({
              visible: true,
              reason: 'Watchdog timer expired (CBError [6] connection timeout). The BluKey closed the link after 10.0s of an idle unauthenticated session.',
              timestamp: new Date().toLocaleTimeString(),
              deviceMac: BLUKEY_METADATA.macAddress,
              deviceName: 'Virtual BluKey Peripheral',
              isAutomaticDrop: true,
            });
            return 0;
          }
          return parseFloat((prev - 0.1).toFixed(1));
        });
      }, 100);
    }
    return () => clearInterval(interval);
  }, [simConnected, simWatchdogActive, simWatchdogSeconds]);

  // Washer cycle timer
  useEffect(() => {
    let cycleInterval: any = null;
    if (simMachineStatus === 'running' && simCycleTimeRemaining > 0) {
      cycleInterval = setInterval(() => {
        setSimCycleTimeRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(cycleInterval);
            setSimMachineStatus('complete');
            addSimLog('✅ Laundry cycle finished! Characteristic A87988B9 restored to 0x01 (Ready).');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(cycleInterval);
  }, [simMachineStatus, simCycleTimeRemaining]);

  const addSimLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setSimLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, 40)]);
  };

  const handleSimConnect = () => {
    setSimConnected(true);
    setSimWatchdogSeconds(10.0);
    setSimWatchdogActive(true);
    setSimWatchdogExpired(false);
    setSimMachineStatus('ready');
    setSimTicketSigned(false);
    setSimNonce('0000000000000000000000000000000000000000');
    addSimLog('Connecting to BluKey (ID: EE80B243-CD8D-4B3E-25F5-38B8ED4AD002)...');
    addSimLog('Connected! Starting 10-second watchdog timer. Discovered 3 services & 10 characteristics.');
  };

  const handleSimDisconnect = () => {
    setSimConnected(false);
    setSimWatchdogActive(false);
    addSimLog('Disconnected from BluKey peripheral.');
  };

  const handleSimReadCapability = () => {
    if (!simConnected) return;
    addSimLog('Read Characteristic 99564A02: 01000218001A001C001D001F0021002200 (Capability Map Decoded: Washer, 7 cycle opcodes)');
  };

  const handleSimRequestNonce = () => {
    if (!simConnected) return;
    // Generate 20 random hex bytes
    const bytes = Array.from({ length: 20 }, () =>
      Math.floor(Math.random() * 256).toString(16).padStart(2, '0')
    ).join('');
    setSimNonce(bytes);
    addSimLog(`Read Characteristic 18CDA784: Fresh Challenge Nonce Generated: ${bytes.slice(0, 16)}...`);
  };

  const handleSimSignTicket = () => {
    if (!simConnected) return;
    if (simNonce === '0000000000000000000000000000000000000000') {
      addSimLog('⚠️ Must retrieve fresh challenge nonce from 18CDA784 first!');
      return;
    }
    setSimTicketSigned(true);
    addSimLog(`Simulated PayRange Cloud API: Signed vend ticket minted with Machine MAC ${BLUKEY_METADATA.macAddress} and cycle ${simSelectedCycle}`);
  };

  const handleSimSendActivation = () => {
    if (!simConnected) return;
    if (!simTicketSigned) {
      addSimLog('⚠️ Cannot activate: No valid signed ticket. PayRange hardware rejects unsigned writes!');
      return;
    }
    // Success: stop watchdog
    setSimWatchdogActive(false);
    setSimMachineStatus('running');
    setSimCycleTimeRemaining(25);
    addSimLog('✅ Wrote signed ticket to Characteristic BF03260C! BluKey hardware signature verified.');
    addSimLog('Optocoupler pulsed! Washing machine motor running. Characteristic A87988B9 set to 0x00 (In-Use).');
  };

  // Web Bluetooth real scanner (Chrome / Edge / Bluefy)
  const handleWebBleScan = async () => {
    if (!webBleSupported) {
      setWebBleStatus('Web Bluetooth is not supported in this browser. Use Chrome or Edge on desktop/Android or Bluefy on iOS.');
      return;
    }
    try {
      setWebBleStatus('Requesting Bluetooth device...');
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          'da2b84f1-6279-48de-bdc0-afbea0226079',
          '0000180a-0000-1000-8000-00805f9b34fb',
          '00001016-d102-11e1-9b23-00025b00a5a5',
        ],
      });

      device.addEventListener('gattserverdisconnected', () => {
        setWebBleDevice(null);
        setDisconnectToast({
          visible: true,
          reason: 'Physical Bluetooth device disconnected unexpectedly.',
          timestamp: new Date().toLocaleTimeString(),
          deviceMac: device?.id || BLUKEY_METADATA.macAddress,
          deviceName: device?.name || 'PayRange BluKey',
          isAutomaticDrop: true,
        });
      });

      setWebBleDevice(device);
      setWebBleStatus(`Connected to: ${device.name || 'Unnamed Device'} (${device.id})`);
    } catch (err: any) {
      setWebBleStatus(`Scan canceled or failed: ${err.message}`);
    }
  };

  const handleToastReconnect = () => {
    setIsReconnecting(true);
    setTimeout(() => {
      setIsReconnecting(false);
      setDisconnectToast(null);
      setReconnectSuccess(true);
      if (mode === 'simulator') {
        handleSimConnect();
      } else {
        handleWebBleScan();
      }
      setTimeout(() => setReconnectSuccess(false), 3000);
    }, 800);
  };

  return (
    <div className="space-y-6 relative">
      {/* Automated Disconnection Banner with Immediate Reconnect Action */}
      <BleConnectionToast
        disconnectInfo={disconnectToast}
        isReconnecting={isReconnecting}
        reconnectSuccess={reconnectSuccess}
        onReconnect={handleToastReconnect}
        onDismiss={() => {
          setDisconnectToast(null);
          setReconnectSuccess(false);
        }}
      />

      {/* Top Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950/40 to-slate-900 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-2">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            Interactive Hardware Testbed
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Live BLE Diagnostic &amp; BluKey Simulator
          </h2>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            Simulate or test the complete PayRange BluKey BLE communication loop, including the 10-second watchdog 
            link timer, challenge-response token generation, and washer activation.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800">
          <button
            onClick={() => setMode('simulator')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              mode === 'simulator' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Virtual Simulator
          </button>
          <button
            onClick={() => setMode('webble')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              mode === 'webble' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Web Bluetooth API
          </button>
        </div>
      </div>

      {mode === 'simulator' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Interactive Controls */}
          <div className="lg:col-span-7 space-y-4">
            {/* Virtual Device Card */}
            <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`h-3.5 w-3.5 rounded-full ${
                      simConnected
                        ? 'bg-green-500 animate-pulse'
                        : simWatchdogExpired
                        ? 'bg-rose-500'
                        : 'bg-slate-600'
                    }`}
                  />
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      Virtual BluKey Peripheral
                      <span className="text-xs font-normal text-slate-400 font-mono">
                        (MAC: {BLUKEY_METADATA.macAddress})
                      </span>
                    </h3>
                    <span className="text-xs text-slate-400">
                      Firmware: v{BLUKEY_METADATA.firmwareRevision} | Software: {BLUKEY_METADATA.softwareRevision}
                    </span>
                  </div>
                </div>

                {/* Connection Toggle */}
                {simConnected ? (
                  <button
                    onClick={handleSimDisconnect}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-rose-300 border border-rose-900/40"
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    onClick={handleSimConnect}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shadow-md shadow-blue-500/20 flex items-center gap-2"
                  >
                    <Bluetooth className="w-4 h-4" />
                    <span>Connect to Virtual BluKey</span>
                  </button>
                )}
              </div>

              {/* Watchdog Bar */}
              {simConnected && (
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      Hardware Watchdog Window:
                    </span>
                    <span
                      className={`font-bold ${
                        simWatchdogSeconds > 4 ? 'text-cyan-400' : 'text-rose-400 animate-bounce'
                      }`}
                    >
                      {simWatchdogSeconds.toFixed(1)}s remaining
                    </span>
                  </div>
                  <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                    <div
                      className={`h-full transition-all duration-100 ${
                        simWatchdogSeconds > 4 ? 'bg-cyan-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${(simWatchdogSeconds / 10.0) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 block">
                    Must send verified ticket to Characteristic BF03260C before timer hits 0.0s!
                  </span>
                </div>
              )}

              {/* Handshake Step Buttons */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                  Simulate iOS Handshake Workflow
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    disabled={!simConnected || simMachineStatus === 'running'}
                    onClick={handleSimReadCapability}
                    className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 disabled:opacity-40 disabled:hover:border-slate-800 text-left transition-all"
                  >
                    <span className="text-xs font-semibold text-white block">1. Read Capability Map</span>
                    <span className="text-[11px] text-slate-400">UUID 99564A02 (17 bytes)</span>
                  </button>

                  <button
                    disabled={!simConnected || simMachineStatus === 'running'}
                    onClick={handleSimRequestNonce}
                    className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 disabled:opacity-40 disabled:hover:border-slate-800 text-left transition-all"
                  >
                    <span className="text-xs font-semibold text-white block">2. Request Challenge Nonce</span>
                    <span className="text-[11px] text-slate-400">UUID 18CDA784 (20 dynamic bytes)</span>
                  </button>

                  <button
                    disabled={!simConnected || simNonce === '0000000000000000000000000000000000000000' || simMachineStatus === 'running'}
                    onClick={handleSimSignTicket}
                    className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 disabled:opacity-40 disabled:hover:border-slate-800 text-left transition-all"
                  >
                    <span className="text-xs font-semibold text-white block">3. Cloud Sign Vend Ticket</span>
                    <span className="text-[11px] text-slate-400">HTTPS /api/v1/machines/vend/sign</span>
                  </button>

                  <button
                    disabled={!simConnected || !simTicketSigned || simMachineStatus === 'running'}
                    onClick={handleSimSendActivation}
                    className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-600/50 hover:bg-emerald-900/40 disabled:opacity-40 text-left transition-all"
                  >
                    <span className="text-xs font-semibold text-emerald-300 block">4. Write Activation Command</span>
                    <span className="text-[11px] text-emerald-400/80">UUID BF03260C (Stops Watchdog)</span>
                  </button>
                </div>
              </div>

              {/* Cycle Selector */}
              <div className="pt-2 border-t border-slate-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                  Select Laundry Machine Cycle
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: '0x0218', name: 'Normal Wash', price: '$1.75' },
                    { id: '0x001A', name: 'Delicate Wool', price: '$1.75' },
                    { id: '0x001D', name: 'Heavy Duty', price: '$2.25' },
                  ].map((cycle) => (
                    <button
                      key={cycle.id}
                      onClick={() => setSimSelectedCycle(cycle.id)}
                      className={`p-2 rounded-xl text-left border transition-all ${
                        simSelectedCycle === cycle.id
                          ? 'bg-blue-600 text-white border-blue-400 shadow'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold block">{cycle.name}</span>
                      <span className="text-[10px] opacity-80 block">{cycle.id} • {cycle.price}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Washer Running Status Card */}
            {simMachineStatus === 'running' && (
              <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-950/60 to-indigo-950/60 border border-blue-500/40 shadow-xl flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-2xl bg-blue-500/20 text-blue-400 animate-spin">
                    <Disc className="w-8 h-8" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-white">Washer Drum Spinning...</h4>
                    <span className="text-xs text-blue-300">
                      Cycle: {simSelectedCycle} • Water Inflow &amp; Agitation Active
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-2xl font-bold font-mono text-cyan-300">
                    00:{simCycleTimeRemaining.toString().padStart(2, '0')}
                  </span>
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider">Remaining</span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Packet Log */}
          <div className="lg:col-span-5 flex flex-col h-[520px] rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-xl">
            <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 font-mono">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Live Protocol Packet Console
              </span>
              <button
                onClick={() => setSimLogs([])}
                className="text-[11px] text-slate-400 hover:text-slate-200"
              >
                Clear
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto font-mono text-xs text-slate-300 space-y-2 bg-slate-950">
              {simLogs.map((log, idx) => (
                <div
                  key={idx}
                  className={`p-2 rounded bg-slate-900/50 border border-slate-900 leading-relaxed ${
                    log.includes('❌')
                      ? 'text-rose-400 border-rose-900/40 bg-rose-950/20'
                      : log.includes('✅')
                      ? 'text-emerald-400 border-emerald-900/40 bg-emerald-950/20'
                      : log.includes('⚠️')
                      ? 'text-amber-400'
                      : 'text-slate-300'
                  }`}
                >
                  {log}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Web Bluetooth Scanner Tab */
        <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Bluetooth className="w-5 h-5 text-blue-400" />
                Web Bluetooth Hardware Scanner
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Scan for physical BLE devices directly from your browser using the W3C Web Bluetooth standard.
              </p>
            </div>

            <button
              onClick={handleWebBleScan}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs sm:text-sm shadow-md shadow-blue-500/20 flex items-center gap-2 self-start sm:self-auto"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Scan for Nearby BLE Devices</span>
            </button>
          </div>

          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300">
            <span className="text-slate-500 block mb-1">Status / Diagnostics:</span>
            <span className="text-cyan-300">{webBleStatus}</span>
          </div>

          {webBleDevice && (
            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-800/40 space-y-2">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                Discovered Physical Device
              </span>
              <div className="text-xs text-slate-200">
                <div>Name: <strong>{webBleDevice.name || 'Unnamed'}</strong></div>
                <div>ID: <code className="font-mono text-emerald-300">{webBleDevice.id}</code></div>
              </div>
            </div>
          )}

          {!webBleSupported && (
            <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-800/40 text-xs text-amber-200">
              Note: Web Bluetooth requires Chrome, Edge, or Bluefy on iOS. If using Safari or standard mobile browsers, 
              CoreBluetooth within a native Swift iOS app is the recommended deployment path.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
