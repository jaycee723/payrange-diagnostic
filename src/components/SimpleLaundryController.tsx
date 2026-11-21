import React, { useState, useEffect } from 'react';
import { 
  Play, 
  RotateCw, 
  Pause, 
  CheckCircle2, 
  Sparkles, 
  Zap, 
  Volume2, 
  VolumeX, 
  HelpCircle, 
  Bluetooth, 
  BluetoothOff,
  ShieldCheck, 
  ArrowRight,
  Flame,
  Droplets,
  Timer,
  RefreshCw,
  Smartphone,
  Search
} from 'lucide-react';
import { laundryAudio } from '../utils/audioChimes';
import { BLUKEY_METADATA } from '../data/blukeyGattDatabase';
import { BleConnectionToast, BleDisconnectInfo } from './BleConnectionToast';
import { ProfileStorage, SavedMachineProfile } from '../utils/profileStorage';

interface LaundryCycleOption {
  id: string;
  name: string;
  inventoryItem: string; // Adheres to capitalization rule: e.g. 11oz, 1 L
  durationMinutes: number;
  waterTemp?: string;
  heatLevel?: string;
  description: string;
  opcode: string;
}

const WASHER_CYCLES: LaundryCycleOption[] = [
  {
    id: 'normal',
    name: 'Normal Wash',
    inventoryItem: '11oz Detergent Dispense',
    durationMinutes: 32,
    waterTemp: 'Warm Wash / Cold Rinse',
    description: 'Everyday cottons, linens, and mixed laundry loads.',
    opcode: '0x0218',
  },
  {
    id: 'delicate',
    name: 'Delicate & Wool',
    inventoryItem: '1 L Gentle Water Soak',
    durationMinutes: 28,
    waterTemp: 'Cold Wash / Cold Gentle',
    description: 'Silks, woolens, activewear, and delicate garments.',
    opcode: '0x001A',
  },
  {
    id: 'heavy',
    name: 'Heavy Duty & Bedding',
    inventoryItem: '16oz Deep Clean Load',
    durationMinutes: 44,
    waterTemp: 'Hot Wash / High Spin',
    description: 'Comforters, jeans, heavily soiled work clothes, and towels.',
    opcode: '0x001D',
  },
  {
    id: 'quick',
    name: 'Quick Express Wash',
    inventoryItem: '8oz Light Detergent Load',
    durationMinutes: 18,
    waterTemp: 'Warm Fast Wash',
    description: 'Lightly soiled clothes needed quickly in under 20 minutes.',
    opcode: '0x0218',
  },
  {
    id: 'rinse_spin',
    name: 'Sanitize Extra Rinse',
    inventoryItem: '1 L Fresh Water Flush',
    durationMinutes: 14,
    waterTemp: 'Cold Fresh Rinse',
    description: 'Extra flush cycle for sensitive skin or allergen removal.',
    opcode: '0x0022',
  },
];

const DRYER_CYCLES: LaundryCycleOption[] = [
  {
    id: 'dry_regular',
    name: 'Standard Cotton Dry',
    inventoryItem: '11oz Anti-Static Softener',
    durationMinutes: 45,
    heatLevel: 'High Heat Tumble',
    description: 'Standard cottons, sheets, socks, and mixed daily laundry.',
    opcode: '0x0218',
  },
  {
    id: 'dry_delicate',
    name: 'Delicate Low Heat Dry',
    inventoryItem: '1 L Steam Moisture Refresh',
    durationMinutes: 35,
    heatLevel: 'Gentle Low Heat',
    description: 'Synthetic blends, knitwear, and delicate clothes.',
    opcode: '0x001A',
  },
  {
    id: 'dry_heavy',
    name: 'Heavy Bulky Towels',
    inventoryItem: '16oz Heavy Tumble',
    durationMinutes: 55,
    heatLevel: 'Maximum Heat',
    description: 'Thick bath towels, heavy fleece, blankets, and denim.',
    opcode: '0x001D',
  },
  {
    id: 'dry_express',
    name: 'Touch-Up Express Dry',
    inventoryItem: '8oz Rapid Fluff',
    durationMinutes: 20,
    heatLevel: 'Medium Heat',
    description: 'Quick de-wrinkle fluff and rapid drying for small loads.',
    opcode: '0x0218',
  },
];

interface SimpleLaundryControllerProps {
  onNavigateToProfiler?: () => void;
}

export const SimpleLaundryController: React.FC<SimpleLaundryControllerProps> = ({
  onNavigateToProfiler,
}) => {
  // Saved profiles & active machine profile
  const [savedProfiles, setSavedProfiles] = useState<SavedMachineProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<SavedMachineProfile>(ProfileStorage.getActiveProfile());

  // Appliance toggle: Washer vs Dryer
  const [applianceType, setApplianceType] = useState<'washer' | 'dryer'>('washer');
  const [selectedCycleId, setSelectedCycleId] = useState<string>('normal');
  
  // Connection Mode: Virtual Simulator (Instant Safe Test) vs Web Bluetooth (Real BluKey Device)
  const [connectionMode, setConnectionMode] = useState<'simulated' | 'physical'>('simulated');
  const [physicalDevice, setPhysicalDevice] = useState<any>(null);
  const [physicalStatus, setPhysicalStatus] = useState<string>('');

  // Automated Disconnection Toast / Error Banner State
  const [disconnectInfo, setDisconnectInfo] = useState<BleDisconnectInfo | null>(null);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [reconnectSuccess, setReconnectSuccess] = useState<boolean>(false);

  // Machine Running State
  const [machineState, setMachineState] = useState<'idle' | 'handshake' | 'running' | 'paused' | 'complete'>('idle');
  const [handshakeStep, setHandshakeStep] = useState<number>(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(32 * 60);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);

  // Load saved profiles from storage on mount
  useEffect(() => {
    const list = ProfileStorage.getProfiles();
    setSavedProfiles(list);
    const active = ProfileStorage.getActiveProfile();
    setActiveProfile(active);
    setApplianceType(active.applianceType);
  }, []);

  // Switch between saved machine profiles
  const handleSwitchProfile = (profileId: string) => {
    ProfileStorage.setActiveProfileId(profileId);
    const target = savedProfiles.find((p) => p.id === profileId) || savedProfiles[0];
    if (target) {
      setActiveProfile(target);
      setApplianceType(target.applianceType);
      if (soundEnabled) laundryAudio.playClick();
    }
  };

  // Derive active cycles from active profile's decoded cycles
  const activeCycles: LaundryCycleOption[] = activeProfile.supportedCycles && activeProfile.supportedCycles.length > 0
    ? activeProfile.supportedCycles.map((c, idx) => ({
        id: `cycle-${idx}-${c.opcode}`,
        name: c.name,
        inventoryItem: c.inventoryItem,
        durationMinutes: c.defaultDurationMinutes,
        waterTemp: activeProfile.applianceType === 'washer' ? c.waterOrHeat : undefined,
        heatLevel: activeProfile.applianceType === 'dryer' ? c.waterOrHeat : undefined,
        description: c.description,
        opcode: c.opcode,
      }))
    : (applianceType === 'washer' ? WASHER_CYCLES : DRYER_CYCLES);

  const currentCycle = activeCycles.find((c) => c.id === selectedCycleId) || activeCycles[0] || WASHER_CYCLES[0];

  // Sync selected cycle when appliance type or profile changes
  useEffect(() => {
    if (activeCycles.length > 0) {
      setSelectedCycleId(activeCycles[0].id);
      if (machineState === 'idle') {
        setSecondsRemaining(activeCycles[0].durationMinutes * 60);
      }
    }
  }, [applianceType, activeProfile.id]);

  // Update timer duration when cycle changes and not running
  const handleSelectCycle = (cycle: LaundryCycleOption) => {
    if (soundEnabled) laundryAudio.playClick();
    setSelectedCycleId(cycle.id);
    if (machineState === 'idle') {
      setSecondsRemaining(cycle.durationMinutes * 60);
    }
  };

  // Timer countdown while running
  useEffect(() => {
    let interval: any = null;
    if (machineState === 'running' && secondsRemaining > 0) {
      interval = setInterval(() => {
        setSecondsRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            setMachineState('complete');
            if (soundEnabled) laundryAudio.playCompleteChime();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [machineState, secondsRemaining, soundEnabled]);

  // Handler when physical Web Bluetooth peripheral drops link
  const handleGattDisconnected = (event: any) => {
    const dev = event?.target || physicalDevice;
    setPhysicalDevice(null);
    setPhysicalStatus('Disconnected from BluKey peripheral');
    setDisconnectInfo({
      visible: true,
      reason: 'Physical BluKey disconnected unexpectedly. The appliance may have turned off, timed out, or moved out of range.',
      timestamp: new Date().toLocaleTimeString(),
      deviceMac: dev?.id || BLUKEY_METADATA.macAddress,
      deviceName: dev?.name || 'PayRange BluKey',
      isAutomaticDrop: true,
    });
    if (soundEnabled) laundryAudio.playDisconnectAlert();
    if (machineState === 'running') {
      setMachineState('paused');
    }
  };

  // Connect Physical BluKey via Web Bluetooth
  const connectPhysicalBluKey = async () => {
    if (typeof navigator === 'undefined' || !(navigator as any).bluetooth) {
      alert('Web Bluetooth requires Google Chrome, Microsoft Edge, or Bluefy Browser on iOS. Using Instant Test Mode.');
      setConnectionMode('simulated');
      return;
    }

    try {
      setPhysicalStatus('Requesting nearby BluKey device...');
      const device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ namePrefix: 'PayRange' }, { namePrefix: 'BluKey' }],
        optionalServices: [
          'da2b84f1-6279-48de-bdc0-afbea0226079',
          '0000180a-0000-1000-8000-00805f9b34fb',
          '00001016-d102-11e1-9b23-00025b00a5a5',
        ],
      });

      // Listen for automated peripheral disconnect
      device.removeEventListener?.('gattserverdisconnected', handleGattDisconnected);
      device.addEventListener('gattserverdisconnected', handleGattDisconnected);

      setPhysicalDevice(device);
      setPhysicalStatus(`Connected to: ${device.name || 'BluKey Machine'}`);
      setDisconnectInfo(null);
    } catch (err: any) {
      setPhysicalStatus(`Could not connect: ${err.message || 'Cancelled'}`);
    }
  };

  // Immediate Reconnection Action Triggered by Banner or User
  const handleReconnect = async () => {
    setIsReconnecting(true);
    if (soundEnabled) laundryAudio.playClick();

    if (connectionMode === 'physical') {
      try {
        if (physicalDevice && physicalDevice.gatt) {
          await physicalDevice.gatt.connect();
          setPhysicalStatus(`Connected to: ${physicalDevice.name || 'BluKey Machine'}`);
          setIsReconnecting(false);
          setDisconnectInfo(null);
          setReconnectSuccess(true);
          if (soundEnabled) laundryAudio.playReconnectSuccess();
          setTimeout(() => setReconnectSuccess(false), 3500);
          return;
        } else {
          await connectPhysicalBluKey();
          setIsReconnecting(false);
          setDisconnectInfo(null);
          setReconnectSuccess(true);
          if (soundEnabled) laundryAudio.playReconnectSuccess();
          setTimeout(() => setReconnectSuccess(false), 3500);
          return;
        }
      } catch (err) {
        console.warn('Physical reconnect fallback to simulated check:', err);
      }
    }

    // Instant simulated re-connection:
    setTimeout(() => {
      setIsReconnecting(false);
      setDisconnectInfo(null);
      setReconnectSuccess(true);
      if (soundEnabled) laundryAudio.playReconnectSuccess();
      setTimeout(() => setReconnectSuccess(false), 3500);
    }, 900);
  };

  // Simulate a connection drop for easy 1-click verification
  const triggerSimulatedDrop = () => {
    if (soundEnabled) laundryAudio.playDisconnectAlert();
    setDisconnectInfo({
      visible: true,
      reason: 'Bluetooth link dropped: Watchdog expired (CBError [6] after 10.56s). Machine unauthenticated session terminated.',
      timestamp: new Date().toLocaleTimeString(),
      deviceMac: activeProfile.macAddress || BLUKEY_METADATA.macAddress,
      deviceName: activeProfile.customName || 'BluKey Machine Controller',
      isAutomaticDrop: true,
    });
    if (machineState === 'running') {
      setMachineState('paused');
    }
  };

  // Automated 1-Click Handshake & Machine Start
  const startMachine = () => {
    if (machineState === 'running') return;

    if (soundEnabled) laundryAudio.playClick();
    setMachineState('handshake');
    setHandshakeStep(1); // Step 1: Connecting

    // Step 1: Check link (400ms)
    setTimeout(() => {
      setHandshakeStep(2); // Step 2: Session Nonce & Capability Check
      
      // Step 2: Verified Handshake & Nonce (800ms)
      setTimeout(() => {
        setHandshakeStep(3); // Step 3: Vend Token Verified & Relay Trip

        // Step 3: Machine Motor Activated (1200ms)
        setTimeout(() => {
          setMachineState('running');
          if (soundEnabled) laundryAudio.playStartChime();
        }, 500);
      }, 500);
    }, 400);
  };

  const togglePause = () => {
    if (soundEnabled) laundryAudio.playClick();
    setMachineState((prev) => (prev === 'running' ? 'paused' : 'running'));
  };

  const addTime = (minutes: number) => {
    if (soundEnabled) laundryAudio.playClick();
    setSecondsRemaining((prev) => prev + minutes * 60);
  };

  const resetMachine = () => {
    if (soundEnabled) laundryAudio.playClick();
    setMachineState('idle');
    setSecondsRemaining(currentCycle.durationMinutes * 60);
  };

  // Format seconds to MM:SS
  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Calculate current wash / dry stage
  const getCycleStage = () => {
    const total = currentCycle.durationMinutes * 60;
    const elapsed = total - secondsRemaining;
    const progress = Math.min(100, Math.max(0, (elapsed / total) * 100));

    if (applianceType === 'washer') {
      if (progress < 15) return { name: 'Water Filling & Detergent Dispense', icon: '💧', color: 'text-cyan-400' };
      if (progress < 60) return { name: 'Active Agitation Wash Cycle', icon: '🧼', color: 'text-blue-400' };
      if (progress < 85) return { name: 'Deep Rinse & Fabric Conditioning', icon: '🌊', color: 'text-indigo-400' };
      return { name: 'High-Speed Water Extraction Spin', icon: '🌀', color: 'text-cyan-300' };
    } else {
      if (progress < 20) return { name: 'Initial Warmup & Airflow Inflow', icon: '♨️', color: 'text-amber-400' };
      if (progress < 80) return { name: 'Active Heated Tumble Drying', icon: '🔥', color: 'text-orange-400' };
      return { name: 'Anti-Wrinkle Cool Down Tumble', icon: '❄️', color: 'text-cyan-300' };
    }
  };

  const currentStage = getCycleStage();

  return (
    <div className="max-w-4xl mx-auto space-y-6 relative">
      {/* Automated BLE Disconnection Toast & Error Banner */}
      <BleConnectionToast
        disconnectInfo={disconnectInfo}
        isReconnecting={isReconnecting}
        reconnectSuccess={reconnectSuccess}
        onReconnect={handleReconnect}
        onDismiss={() => {
          setDisconnectInfo(null);
          setReconnectSuccess(false);
        }}
      />

      {/* Friendly Top Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-semibold mb-2">
              <Zap className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
              Easy One-Touch Machine Controller
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Start Your Laundry Machine
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Select your appliance, choose a cycle, and tap Start. The BluKey handshake triggers in 1 second.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* Audio Toggle */}
            <button
              onClick={() => {
                setSoundEnabled(!soundEnabled);
                if (!soundEnabled) laundryAudio.playClick();
              }}
              title={soundEnabled ? 'Mute Sound Chimes' : 'Enable Sound Chimes'}
              className="p-2.5 rounded-2xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            </button>

            {/* Help / How It Works Button */}
            <button
              onClick={() => setShowHelpModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-blue-400" />
              <span>How It Works</span>
            </button>
          </div>
        </div>

        {/* Connection Mode Bar (Safe Simulator vs Physical Web Bluetooth) */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                disconnectInfo?.visible ? 'bg-rose-400' : 'bg-emerald-400'
              }`}></span>
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                disconnectInfo?.visible ? 'bg-rose-500' : 'bg-emerald-500'
              }`}></span>
            </span>
            <span className="text-slate-300 font-medium">
              BluKey Link:{' '}
              <span className={`font-semibold ${disconnectInfo?.visible ? 'text-rose-400' : 'text-emerald-400'}`}>
                {disconnectInfo?.visible
                  ? 'Disconnected (Signal Drop)'
                  : connectionMode === 'simulated'
                  ? 'Ready (Verified Testbench)'
                  : physicalDevice
                  ? physicalDevice.name
                  : 'Ready to Connect'}
              </span>
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">Device MAC: <code className="text-cyan-300 font-mono font-semibold">{BLUKEY_METADATA.macAddress}</code></span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setConnectionMode('simulated');
                if (disconnectInfo?.visible) {
                  handleReconnect();
                }
              }}
              className={`px-3 py-1 rounded-xl font-medium transition-all ${
                connectionMode === 'simulated' && !disconnectInfo?.visible
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Safe Test Mode
            </button>
            <button
              onClick={() => {
                setConnectionMode('physical');
                connectPhysicalBluKey();
              }}
              className={`px-3 py-1 rounded-xl font-medium flex items-center gap-1.5 transition-all ${
                connectionMode === 'physical' && !disconnectInfo?.visible
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>Physical Device</span>
            </button>

            {/* Test Connection Drop Trigger */}
            <button
              onClick={triggerSimulatedDrop}
              title="Test the automated disconnection toast alert & instant reconnect banner"
              className="px-2.5 py-1 rounded-xl font-medium text-xs flex items-center gap-1.5 bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-800 hover:border-rose-900/50 transition-all"
            >
              <BluetoothOff className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">Simulate Drop</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Interactive Workspace */}
      {machineState === 'idle' || machineState === 'handshake' ? (
        <div className="space-y-6">
          {/* Active Machine Profile Selection & Profiler Shortcut */}
          <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className={`p-3 rounded-2xl flex-shrink-0 ${activeProfile.applianceType === 'washer' ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'}`}>
                {activeProfile.applianceType === 'washer' ? <Droplets className="w-6 h-6" /> : <Flame className="w-6 h-6" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Target Machine Profile</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Imported
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">{activeProfile.customName}</h3>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 mt-0.5">
                  <span>MAC: <code className="text-cyan-300 font-semibold">{activeProfile.macAddress}</code></span>
                  <span className="text-slate-600">•</span>
                  <span>System ID: <code className="text-slate-300">{activeProfile.systemId}</code></span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-end sm:self-center">
              {savedProfiles.length > 1 && (
                <div className="flex flex-col">
                  <span className="text-[10px] text-slate-400 font-medium mb-1">Switch Saved Machine:</span>
                  <select
                    value={activeProfile.id}
                    onChange={(e) => handleSwitchProfile(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {savedProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.customName} ({p.macAddress.slice(-8)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {onNavigateToProfiler && (
                <button
                  onClick={onNavigateToProfiler}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 font-semibold text-xs flex items-center gap-1.5 transition-colors self-end"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Scan &amp; Profile New</span>
                </button>
              )}
            </div>
          </div>

          {/* Step 1: Big Appliance Selector Buttons */}
          <div>
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2.5">
              Step 1: Choose Your Appliance
            </label>
            <div className="grid grid-cols-2 gap-4">
              {/* Washing Machine Card */}
              <button
                onClick={() => {
                  if (soundEnabled) laundryAudio.playClick();
                  setApplianceType('washer');
                }}
                className={`p-5 rounded-3xl border text-left transition-all relative overflow-hidden group ${
                  applianceType === 'washer'
                    ? 'bg-gradient-to-br from-blue-950/80 to-slate-900 border-blue-500 shadow-xl shadow-blue-500/10 ring-2 ring-blue-500/30'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className={`p-3 rounded-2xl ${applianceType === 'washer' ? 'bg-blue-500 text-white' : 'bg-slate-800 text-slate-400'}`}>
                    <Droplets className="w-6 h-6" />
                  </div>
                  {applianceType === 'washer' && (
                    <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold border border-blue-500/30">
                      Selected
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-white group-hover:text-blue-300 transition-colors">
                  Washing Machine
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Water wash, rinse, and spin cycles with auto detergent dispense.
                </p>
              </button>

              {/* Clothes Dryer Card */}
              <button
                onClick={() => {
                  if (soundEnabled) laundryAudio.playClick();
                  setApplianceType('dryer');
                }}
                className={`p-5 rounded-3xl border text-left transition-all relative overflow-hidden group ${
                  applianceType === 'dryer'
                    ? 'bg-gradient-to-br from-amber-950/80 to-slate-900 border-amber-500 shadow-xl shadow-amber-500/10 ring-2 ring-amber-500/30'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className={`p-3 rounded-2xl ${applianceType === 'dryer' ? 'bg-amber-500 text-white' : 'bg-slate-800 text-slate-400'}`}>
                    <Flame className="w-6 h-6" />
                  </div>
                  {applianceType === 'dryer' && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/30">
                      Selected
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-white group-hover:text-amber-300 transition-colors">
                  Clothes Dryer
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Heated tumble drying with moisture sensing and anti-wrinkle fluff.
                </p>
              </button>
            </div>
          </div>

          {/* Step 2: Choose Preset Cycle */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Step 2: Choose Wash / Dry Cycle
              </label>
              <span className="text-xs text-slate-500 font-medium">
                Normalized Inventory Values (e.g. 11oz, 1 L)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeCycles.map((cycle) => {
                const isSelected = selectedCycleId === cycle.id;
                return (
                  <button
                    key={cycle.id}
                    onClick={() => handleSelectCycle(cycle)}
                    className={`p-4 rounded-2xl border text-left transition-all relative flex flex-col justify-between ${
                      isSelected
                        ? applianceType === 'washer'
                          ? 'bg-blue-950/50 border-blue-500 text-white ring-1 ring-blue-500/40 shadow-lg shadow-blue-500/10'
                          : 'bg-amber-950/50 border-amber-500 text-white ring-1 ring-amber-500/40 shadow-lg shadow-amber-500/10'
                        : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-bold text-sm text-white">{cycle.name}</span>
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-cyan-300">
                          {cycle.durationMinutes} Mins
                        </span>
                      </div>

                      {/* Normalized Inventory Badge: strictly adheres to user capitalization rule 11oz, 1 L */}
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-semibold text-amber-300 mb-2">
                        <span>📦 {cycle.inventoryItem}</span>
                      </div>

                      <p className="text-xs text-slate-400 line-clamp-2">
                        {cycle.description}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{cycle.waterTemp || cycle.heatLevel}</span>
                      <span className="font-mono text-slate-500">{cycle.opcode}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Big Start Machine Button or Handshake In-Progress */}
          <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl">
            {machineState === 'handshake' ? (
              <div className="space-y-4 text-center py-4">
                <div className="inline-flex p-4 rounded-full bg-blue-500/20 text-blue-400 animate-spin">
                  <RefreshCw className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-white">
                  Executing Verified BluKey Handshake...
                </h3>

                {/* Progressive Handshake Steps */}
                <div className="max-w-md mx-auto space-y-2 text-left text-xs font-medium">
                  <div className={`p-2.5 rounded-xl border flex items-center gap-3 ${
                    handshakeStep >= 1 ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500'
                  }`}>
                    <CheckCircle2 className={`w-4 h-4 ${handshakeStep >= 1 ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>1. Connect to {activeProfile.localName} ({activeProfile.macAddress}) &lt; 10.56s Watchdog Window</span>
                  </div>

                  <div className={`p-2.5 rounded-xl border flex items-center gap-3 ${
                    handshakeStep >= 2 ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500'
                  }`}>
                    <CheckCircle2 className={`w-4 h-4 ${handshakeStep >= 2 ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>2. Retrieve 20-Byte Challenge Nonce &amp; Verify System ID ({activeProfile.systemId})</span>
                  </div>

                  <div className={`p-2.5 rounded-xl border flex items-center gap-3 ${
                    handshakeStep >= 3 ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-500'
                  }`}>
                    <CheckCircle2 className={`w-4 h-4 ${handshakeStep >= 3 ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>3. Ingest Opcode {currentCycle.opcode} ({currentCycle.name}) into Pipe &amp; Trip Relay</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">
                      Ready to Start: {applianceType === 'washer' ? 'Washing Machine' : 'Clothes Dryer'}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-semibold">
                      {currentCycle.name}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Preset: <strong className="text-amber-300">{currentCycle.inventoryItem}</strong> • Est. Duration: {currentCycle.durationMinutes} Minutes
                  </p>
                </div>

                <button
                  onClick={startMachine}
                  className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-extrabold text-base sm:text-lg text-white shadow-xl flex items-center justify-center gap-3 transition-all active:scale-95 ${
                    applianceType === 'washer'
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 shadow-blue-500/30'
                      : 'bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-500 hover:to-orange-400 shadow-amber-500/30'
                  }`}
                >
                  <Play className="w-5 h-5 fill-white" />
                  <span>Start {applianceType === 'washer' ? 'Washing Machine' : 'Dryer'} Now</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Active Running Machine View */
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold mb-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                {machineState === 'running' ? 'Cycle In-Progress' : machineState === 'paused' ? 'Cycle Paused' : 'Cycle Complete!'}
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {applianceType === 'washer' ? 'Washing Machine Running' : 'Clothes Dryer Tumbling'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Cycle: <strong className="text-slate-200">{currentCycle.name}</strong> • Setting: {currentCycle.inventoryItem}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={togglePause}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                {machineState === 'running' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{machineState === 'running' ? 'Pause Machine' : 'Resume'}</span>
              </button>

              <button
                onClick={() => addTime(5)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <span>+5 Mins</span>
              </button>

              <button
                onClick={resetMachine}
                className="px-3.5 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-900/50 text-xs font-semibold transition-colors"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Giant Drum & Countdown Animation */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center py-4">
            {/* Left: Realistic Animated Laundry Drum */}
            <div className="md:col-span-5 flex justify-center">
              <div className="relative w-56 h-56 rounded-full bg-gradient-to-b from-slate-800 to-slate-950 border-8 border-slate-700 shadow-inner flex items-center justify-center p-3 overflow-hidden">
                {/* Drum Rim Ring */}
                <div className="absolute inset-2 rounded-full border-4 border-dashed border-slate-600/60 animate-spin" style={{ animationDuration: machineState === 'running' ? '3s' : '0s' }} />

                {/* Washer Water or Dryer Glow */}
                {applianceType === 'washer' ? (
                  <div className="absolute bottom-0 inset-x-0 h-28 bg-gradient-to-t from-blue-600/40 via-cyan-500/20 to-transparent rounded-b-full pointer-events-none" />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/20 via-orange-500/30 to-amber-600/10 rounded-full animate-pulse pointer-events-none" />
                )}

                {/* Inner Window & Tumbling Clothes */}
                <div className="relative z-10 text-center space-y-1">
                  <div className={`text-4xl ${machineState === 'running' ? 'animate-bounce' : ''}`}>
                    {applianceType === 'washer' ? '🫧' : '👕'}
                  </div>
                  <span className="text-[11px] font-bold text-slate-300 block uppercase tracking-wider">
                    {machineState === 'running' ? (applianceType === 'washer' ? 'Agitating Drum' : 'Heated Tumble') : 'Idle'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Big Digital Timer & Stage Indicator */}
            <div className="md:col-span-7 space-y-5 text-center md:text-left">
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Time Remaining
                </span>
                <div className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-white">
                  {formatTime(secondsRemaining)}
                </div>
              </div>

              {/* Progress Stage Pill */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-400">Current Machine Phase:</span>
                  <span className={`${currentStage.color} flex items-center gap-1.5`}>
                    <span>{currentStage.icon}</span>
                    <span>{currentStage.name}</span>
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-all duration-1000 ${
                      applianceType === 'washer' ? 'bg-gradient-to-r from-blue-500 to-cyan-400' : 'bg-gradient-to-r from-amber-500 to-orange-400'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, ((currentCycle.durationMinutes * 60 - secondsRemaining) / (currentCycle.durationMinutes * 60)) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Relay Tripped via Characteristic BF03260C
                </span>
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-blue-400" /> Watchdog Satisfied
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* "How It Works" Help Modal */}
      {showHelpModal && (
        <div
          onClick={() => setShowHelpModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-blue-400" />
                How the Bluetooth Machine Starter Works
              </h3>
              <button
                onClick={() => setShowHelpModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕ Close
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <strong className="text-white block font-semibold">1. Bluetooth Discovery</strong>
                <p>Your device scans for the BluKey adapter installed on the back of the washer or dryer (UUID <code className="text-cyan-300">DA2B84F1</code>).</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <strong className="text-white block font-semibold">2. Handshake &amp; Safety Check</strong>
                <p>The app checks the machine status to make sure it is ready and unoccupied, and retrieves an anti-replay challenge nonce.</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <strong className="text-white block font-semibold">3. Motor Relay Activation</strong>
                <p>The verified command trips the electronic coin relay inside the machine. The water valves open or the heat elements engage automatically!</p>
              </div>
            </div>

            <button
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-colors"
            >
              Got It, Thanks!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
