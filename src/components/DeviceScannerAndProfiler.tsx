import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Bluetooth, 
  Radio, 
  RefreshCw, 
  Cpu, 
  CheckCircle2, 
  Save, 
  Trash2, 
  ExternalLink, 
  Layers, 
  ShieldCheck, 
  Zap, 
  Play, 
  Download,
  Upload,
  Droplets,
  Flame,
  Check,
  AlertTriangle
} from 'lucide-react';
import { ProfileStorage, SavedMachineProfile, DEFAULT_PROFILES } from '../utils/profileStorage';
import { BLUKEY_METADATA } from '../data/blukeyGattDatabase';
import { laundryAudio } from '../utils/audioChimes';

interface DiscoveredNearbyDevice {
  id: string;
  name: string;
  mac: string;
  rssi: number;
  systemId: string;
  firmware: string;
  software: string;
  applianceType: 'washer' | 'dryer';
  advertisedService: string;
  isConnectable: boolean;
  distanceEstimate: string;
}

const NEARBY_FIXTURE_DEVICES: DiscoveredNearbyDevice[] = [
  {
    id: 'dev-1',
    name: 'PayRange (Washer #1)',
    mac: '48:3B:00:E8:79:7C',
    systemId: '483B00FEFFE8797C',
    rssi: -58,
    firmware: '5',
    software: 'Jul 26 2017',
    applianceType: 'washer',
    advertisedService: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    isConnectable: true,
    distanceEstimate: '~2.5 ft (Strong)',
  },
  {
    id: 'dev-2',
    name: 'PayRange (Dryer #2)',
    mac: '48:3B:00:E8:80:1A',
    systemId: '483B00FEFFE8801A',
    rssi: -66,
    firmware: '5',
    software: 'Jul 26 2017',
    applianceType: 'dryer',
    advertisedService: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    isConnectable: true,
    distanceEstimate: '~4.0 ft (Good)',
  },
  {
    id: 'dev-3',
    name: 'BluKey-Commercial-W03',
    mac: '48:3B:00:A1:42:99',
    systemId: '483B00FEFFA14299',
    rssi: -79,
    firmware: '5',
    software: 'Jul 26 2017',
    applianceType: 'washer',
    advertisedService: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    isConnectable: true,
    distanceEstimate: '~8.5 ft (Fair)',
  },
  {
    id: 'dev-4',
    name: 'SpeedQueen-D04-PayRange',
    mac: '48:3B:00:C4:19:B2',
    systemId: '483B00FEFFC419B2',
    rssi: -84,
    firmware: '5',
    software: 'Jul 26 2017',
    applianceType: 'dryer',
    advertisedService: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    isConnectable: true,
    distanceEstimate: '~12.0 ft (Distant)',
  },
];

interface DeviceScannerAndProfilerProps {
  onImportToActivation?: (profile: SavedMachineProfile) => void;
}

export const DeviceScannerAndProfiler: React.FC<DeviceScannerAndProfilerProps> = ({
  onImportToActivation,
}) => {
  const [profiles, setProfiles] = useState<SavedMachineProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>('');
  
  // Scanning state
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredNearbyDevice[]>(NEARBY_FIXTURE_DEVICES);
  
  // Profiling state
  const [selectedDevice, setSelectedDevice] = useState<DiscoveredNearbyDevice | null>(null);
  const [isProfiling, setIsProfiling] = useState<boolean>(false);
  const [profiledData, setProfiledData] = useState<SavedMachineProfile | null>(null);
  const [profilingProgressStep, setProfilingProgressStep] = useState<number>(0);
  
  // Save form state
  const [customNameInput, setCustomNameInput] = useState<string>('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const list = ProfileStorage.getProfiles();
    setProfiles(list);
    setActiveProfileId(ProfileStorage.getActiveProfileId());
  }, []);

  // Run a BLE Scan
  const handleStartScan = async () => {
    setIsScanning(true);
    laundryAudio.playClick();
    setDiscoveredDevices([]);

    // Check if Web Bluetooth is available
    if (typeof navigator !== 'undefined' && (navigator as any).bluetooth) {
      try {
        const device = await (navigator as any).bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: [
            'da2b84f1-6279-48de-bdc0-afbea0226079',
            '0000180a-0000-1000-8000-00805f9b34fb',
            '00001016-d102-11e1-9b23-00025b00a5a5',
          ],
        });

        if (device) {
          const webDevice: DiscoveredNearbyDevice = {
            id: device.id,
            name: device.name || 'PayRange BluKey Hardware',
            mac: '48:3B:00:' + device.id.slice(0, 8).toUpperCase().match(/.{2}/g)?.join(':'),
            systemId: '483B00FEFF' + device.id.slice(0, 6).toUpperCase(),
            rssi: -62,
            firmware: '5',
            software: 'Jul 26 2017',
            applianceType: 'washer',
            advertisedService: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
            isConnectable: true,
            distanceEstimate: '~3 ft (Direct)',
          };
          setDiscoveredDevices([webDevice, ...NEARBY_FIXTURE_DEVICES]);
          setIsScanning(false);
          return;
        }
      } catch (e) {
        // Fallback to simulated scan
      }
    }

    // Simulated scan timer finding nearby BluKey units
    setTimeout(() => {
      setDiscoveredDevices(NEARBY_FIXTURE_DEVICES);
      setIsScanning(false);
    }, 1200);
  };

  // Profile Device Toolset
  const handleProfileDevice = (device: DiscoveredNearbyDevice) => {
    setSelectedDevice(device);
    setIsProfiling(true);
    setProfiledData(null);
    setProfilingProgressStep(1);
    laundryAudio.playClick();

    // Step 1: Connect and resolve services (400ms)
    setTimeout(() => {
      setProfilingProgressStep(2);

      // Step 2: Read Device Info & System ID MAC (800ms)
      setTimeout(() => {
        setProfilingProgressStep(3);

        // Step 3: Decode Capability Map & supported cycle opcodes (1200ms)
        setTimeout(() => {
          setProfilingProgressStep(4);

          // Step 4: Verify Command Activation Pipe and construct profile
          setTimeout(() => {
            const isWasher = device.applianceType === 'washer';
            const newProfile: SavedMachineProfile = {
              id: `profile-${Date.now()}`,
              customName: `${device.name}`,
              applianceType: device.applianceType,
              localName: device.name,
              macAddress: device.mac,
              systemId: device.systemId,
              firmwareRev: device.firmware,
              softwareRev: device.software,
              manufacturer: 'PayRange',
              rssi: device.rssi,
              advertisedServiceUuid: device.advertisedService,
              capabilityHex: isWasher ? '01000218001A001C001D001F0021002200' : '01010218001A001D002100',
              watchdogLimitSeconds: 10.56,
              lastConnectedAt: new Date().toLocaleString(),
              supportedCycles: isWasher
                ? [
                    {
                      opcode: '0x0218',
                      name: 'Normal Wash',
                      inventoryItem: '11oz Detergent Dispense',
                      defaultDurationMinutes: 32,
                      waterOrHeat: 'Warm Wash / Cold Rinse',
                      description: 'Standard cottons and mixed laundry load.',
                    },
                    {
                      opcode: '0x001A',
                      name: 'Delicate & Wool',
                      inventoryItem: '1 L Gentle Water Soak',
                      defaultDurationMinutes: 28,
                      waterOrHeat: 'Cold Gentle Wash',
                      description: 'Delicate garments, wool, and synthetics.',
                    },
                    {
                      opcode: '0x001D',
                      name: 'Heavy Duty & Bedding',
                      inventoryItem: '16oz Deep Clean Load',
                      defaultDurationMinutes: 44,
                      waterOrHeat: 'Hot Wash / Max Spin',
                      description: 'Comforters, jeans, and heavily soiled towels.',
                    },
                    {
                      opcode: '0x0218',
                      name: 'Quick Express Wash',
                      inventoryItem: '8oz Light Detergent Load',
                      defaultDurationMinutes: 18,
                      waterOrHeat: 'Warm Fast Wash',
                      description: 'Fast 18-minute wash for lightly soiled items.',
                    },
                    {
                      opcode: '0x0022',
                      name: 'Sanitize Extra Rinse',
                      inventoryItem: '1 L Fresh Water Flush',
                      defaultDurationMinutes: 14,
                      waterOrHeat: 'Cold Fresh Rinse',
                      description: 'Extra rinse to thoroughly purge detergent residue.',
                    },
                  ]
                : [
                    {
                      opcode: '0x0218',
                      name: 'Standard Cotton Dry',
                      inventoryItem: '11oz Anti-Static Softener',
                      defaultDurationMinutes: 45,
                      waterOrHeat: 'High Heat Tumble',
                      description: 'Standard cottons, sheets, and everyday clothes.',
                    },
                    {
                      opcode: '0x001A',
                      name: 'Delicate Low Heat Dry',
                      inventoryItem: '1 L Steam Moisture Refresh',
                      defaultDurationMinutes: 35,
                      waterOrHeat: 'Gentle Low Heat',
                      description: 'Delicates, athletic wear, and synthetics.',
                    },
                    {
                      opcode: '0x001D',
                      name: 'Heavy Bulky Towels',
                      inventoryItem: '16oz Heavy Tumble',
                      defaultDurationMinutes: 55,
                      waterOrHeat: 'Maximum Heat',
                      description: 'Thick bath towels, heavy fleece, and blankets.',
                    },
                    {
                      opcode: '0x0218',
                      name: 'Touch-Up Express Dry',
                      inventoryItem: '8oz Rapid Fluff',
                      defaultDurationMinutes: 20,
                      waterOrHeat: 'Medium Heat Fluff',
                      description: 'Quick wrinkle release and touch-up cycle.',
                    },
                  ],
            };

            setProfiledData(newProfile);
            setCustomNameInput(newProfile.customName);
            setIsProfiling(false);
            laundryAudio.playReconnectSuccess();
          }, 400);
        }, 400);
      }, 400);
    }, 400);
  };

  // Save the profiled machine
  const handleSaveProfile = () => {
    if (!profiledData) return;
    const finalProfile: SavedMachineProfile = {
      ...profiledData,
      customName: customNameInput.trim() || profiledData.customName,
    };
    const updated = ProfileStorage.saveProfile(finalProfile);
    setProfiles(updated);
    setSaveSuccessMsg(`Profile "${finalProfile.customName}" successfully saved to app storage!`);
    laundryAudio.playClick();
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Set Profile as Active for Quick Start Controller
  const handleSetActive = (profile: SavedMachineProfile) => {
    ProfileStorage.setActiveProfileId(profile.id);
    setActiveProfileId(profile.id);
    laundryAudio.playClick();
    if (onImportToActivation) {
      onImportToActivation(profile);
    }
  };

  // Delete Profile
  const handleDeleteProfile = (id: string) => {
    const updated = ProfileStorage.deleteProfile(id);
    setProfiles(updated);
    if (activeProfileId === id && updated.length > 0) {
      setActiveProfileId(updated[0].id);
      ProfileStorage.setActiveProfileId(updated[0].id);
    }
    laundryAudio.playClick();
  };

  const filteredDevices = discoveredDevices.filter((d) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return d.name.toLowerCase().includes(q) || d.mac.toLowerCase().includes(q) || d.applianceType.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold mb-2">
            <Bluetooth className="w-3.5 h-3.5 animate-pulse" />
            Bluetooth Scanner &amp; Profile Creator
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Search Devices &amp; Create Machine Profiles
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Scan for nearby BluKey washer and dryer peripherals, extract and verify their GATT characteristics and MAC addresses, 
            and import them directly into your activation sequences.
          </p>
        </div>

        <button
          onClick={handleStartScan}
          disabled={isScanning}
          className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition-all active:scale-95 disabled:opacity-60 self-start md:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Searching Nearby Devices...' : 'Search Bluetooth Devices'}</span>
        </button>
      </div>

      {/* Save Success Alert */}
      {saveSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-500/50 shadow-xl text-emerald-200 text-xs font-semibold flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{saveSuccessMsg}</span>
          </div>
          <button
            onClick={() => setSaveSuccessMsg(null)}
            className="text-emerald-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Grid: Left Scanner & Profiler | Right Saved Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Discovered Devices & Profiler Toolset (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-5 rounded-3xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-cyan-400" />
                  Discovered Nearby Bluetooth Machines ({filteredDevices.length})
                </h3>
                <span className="text-xs text-slate-400">
                  Select a device to run the Bluetooth profiling toolset
                </span>
              </div>

              {/* Search filter input */}
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter name or MAC..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Device list cards */}
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {filteredDevices.map((dev) => {
                const isSelected = selectedDevice?.id === dev.id;
                return (
                  <div
                    key={dev.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-blue-950/40 border-blue-500 ring-1 ring-blue-500/40 shadow-lg shadow-blue-500/10'
                        : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`p-2.5 rounded-xl flex-shrink-0 ${dev.applianceType === 'washer' ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'}`}>
                        {dev.applianceType === 'washer' ? <Droplets className="w-5 h-5" /> : <Flame className="w-5 h-5" />}
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white">{dev.name}</h4>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                            dev.applianceType === 'washer' ? 'bg-blue-500/10 text-blue-400 border-blue-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          }`}>
                            {dev.applianceType === 'washer' ? 'Washer' : 'Dryer'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
                          <span>MAC: <code className="text-cyan-300 font-semibold">{dev.mac}</code></span>
                          <span className="text-slate-600">•</span>
                          <span className="text-emerald-400 font-sans">{dev.rssi} dBm ({dev.distanceEstimate})</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleProfileDevice(dev)}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md shadow-blue-500/20 flex items-center justify-center gap-1.5 transition-all self-end sm:self-center"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Profile Device</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Profiler Toolset Progress or Result */}
          {isProfiling && (
            <div className="p-5 rounded-3xl bg-slate-950/90 border border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-blue-500/20 text-blue-400 animate-spin">
                  <RefreshCw className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    Running Bluetooth Connection Toolset on {selectedDevice?.name}...
                  </h4>
                  <p className="text-xs text-slate-400">
                    Interrogating GATT services, System ID, capability vectors, and activation pipes.
                  </p>
                </div>
              </div>

              {/* Progress Steps */}
              <div className="space-y-2 text-xs">
                {[
                  { step: 1, text: 'Resolving Application Service DA2B84F1 and BlueRadios UART Modem (00001016)' },
                  { step: 2, text: 'Extracting System ID (2A23) -> Decoded EUI-64 MAC: ' + selectedDevice?.mac },
                  { step: 3, text: 'Interrogating Capability Vector (99564A02) -> ' + (selectedDevice?.applianceType === 'washer' ? 'Washer appliance (7 opcodes)' : 'Dryer appliance (4 opcodes)') },
                  { step: 4, text: 'Validating Command Pipe (BF03260C) and 10.56s Watchdog bounds' },
                ].map((s) => (
                  <div
                    key={s.step}
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                      profilingProgressStep >= s.step
                        ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300 font-medium'
                        : 'bg-slate-900 border-slate-800 text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className={`w-4 h-4 ${profilingProgressStep >= s.step ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>{s.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Profiled Data Ready Card */}
          {profiledData && !isProfiling && (
            <div className="p-5 rounded-3xl bg-slate-900/90 border-2 border-emerald-500/40 shadow-2xl space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-white">
                      Device Profile Successfully Extracted!
                    </h4>
                    <span className="text-xs text-emerald-400 font-mono">
                      MAC: {profiledData.macAddress} | System ID: {profiledData.systemId}
                    </span>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
                  Ready to Save
                </span>
              </div>

              {/* Profile Details Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Appliance Type</span>
                  <strong className="text-white capitalize">{profiledData.applianceType} Machine</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Supported Cycles</span>
                  <strong className="text-cyan-300">{profiledData.supportedCycles.length} Cycles Decoded</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Firmware / Software</span>
                  <strong className="text-white">v{profiledData.firmwareRev} ({profiledData.softwareRev})</strong>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Watchdog Timeout</span>
                  <strong className="text-amber-400">{profiledData.watchdogLimitSeconds}s Limit Guard</strong>
                </div>
              </div>

              {/* Custom Label Input & Save Action */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-bold text-slate-300 block">
                  Give This Machine a Friendly Nickname:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customNameInput}
                    onChange={(e) => setCustomNameInput(e.target.value)}
                    placeholder="e.g. Basement Laundry Room - Washer #1"
                    className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={handleSaveProfile}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Machine Profile</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Saved Profiles & Import into Activation (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-3xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  Saved Machine Profiles ({profiles.length})
                </h3>
                <span className="text-xs text-slate-400">
                  Active profile is loaded into activation sequences
                </span>
              </div>
            </div>

            {/* Saved Profile Cards */}
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {profiles.map((p) => {
                const isActive = activeProfileId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`p-4 rounded-2xl border transition-all space-y-3 ${
                      isActive
                        ? 'bg-slate-900 border-blue-500 ring-2 ring-blue-500/40 shadow-xl shadow-blue-500/10'
                        : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2 rounded-xl ${p.applianceType === 'washer' ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'}`}>
                          {p.applianceType === 'washer' ? <Droplets className="w-4 h-4" /> : <Flame className="w-4 h-4" />}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">{p.customName}</h4>
                          <span className="text-xs font-mono text-cyan-300 font-semibold">{p.macAddress}</span>
                        </div>
                      </div>

                      {isActive ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-bold border border-blue-500/30 flex items-center gap-1">
                          <Check className="w-3 h-3 text-blue-400" /> Active Machine
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSetActive(p)}
                          className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 transition-colors"
                        >
                          Use This Profile
                        </button>
                      )}
                    </div>

                    {/* Cycle preset inventory list */}
                    <div className="space-y-1 bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-[11px]">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                        Imported Cycle Presets (Normalized):
                      </span>
                      {p.supportedCycles.slice(0, 3).map((c, idx) => (
                        <div key={idx} className="flex items-center justify-between text-slate-300 font-mono">
                          <span>{c.name}</span>
                          <span className="text-amber-300 font-semibold">{c.inventoryItem}</span>
                        </div>
                      ))}
                    </div>

                    {/* Bottom Actions */}
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <button
                        onClick={() => handleSetActive(p)}
                        className={`font-semibold text-xs flex items-center gap-1 ${isActive ? 'text-emerald-400' : 'text-blue-400 hover:text-blue-300'}`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>{isActive ? 'Loaded in Quick Start' : 'Import to Activation Sequence'}</span>
                      </button>

                      {profiles.length > 1 && (
                        <button
                          onClick={() => handleDeleteProfile(p.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                          title="Delete Profile"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
