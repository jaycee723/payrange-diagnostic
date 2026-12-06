import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  Radio,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Droplets,
  Flame,
  Play,
  Save,
  Trash2,
  Copy,
  Check,
  Unplug,
  Activity,
  Signal,
  Sparkles,
  KeyRound,
  Globe,
  Download,
  Upload,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';
import {
  BLE_UUIDS,
  ScannedBleDevice,
  hexToUint8Array,
  normalizeUuid,
} from '../services/webBluetoothService';
import {
  ProfileStorage,
  SavedMachineProfile,
} from '../utils/profileStorage';
import {
  resolveMachineCycles,
  buildMachineProfile,
} from '../utils/machinePresets';
import { getRssiMetrics } from '../utils/rssiUtils';
import { validateOperatorEndpointSecurity } from '../data/payrangeDomainSecurity';
import { SignalBars, RssiSparkline } from './RssiSignalVisuals';
import { BlePlatformBanner } from './BlePlatformBanner';
import { GeminiBluKeyAssistant } from './GeminiBluKeyAssistant';
import {
  buildPayRangeSupportJsonBundle,
  buildPayRangeSupportTextExport,
} from '../utils/blukeySupportDossier';
import {
  BluKeyHardwareModelId,
  PAYRANGE_COMMERCIAL_SPECS,
} from '../data/payrangeCommercialSpecs';
import {
  normalizeTokenInputToHex,
  parseAndValidateToken168,
  validateCustomOperatorBackendUrl,
  type ParsedToken168Result,
  type TokenHardwareGeneration,
  type TokenReplayWindowHours,
} from '../data/payrangeToken168';
import { Token168Inspector } from './Token168Inspector';
import { laundryAudio } from '../utils/audioChimes';

interface UnifiedMachineDashboardProps {
  onOpenIntegrationTab?: () => void;
}

interface ActivationStep {
  label: string;
  status: 'idle' | 'running' | 'done' | 'error';
  detail?: string;
}

export const UnifiedMachineDashboard: React.FC<UnifiedMachineDashboardProps> = ({
  onOpenIntegrationTab,
}) => {
  const {
    env,
    discoveredDevices,
    connectedDevice,
    services,
    isScanning,
    isLiveLeScanning,
    isConnecting,
    connectingDeviceId,
    isBackgroundSyncActive,
    scanForDevice,
    startLiveLeScan,
    stopLiveLeScan,
    enableBeacioBackgroundSync,
    refreshPairedDevices,
    connectDevice,
    disconnectDevice,
    startRssiWatch,
    stopRssiWatch,
    readCharacteristic,
    writeCharacteristic,
  } = useBluetooth();

  // Discovery & Profile state
  const [filterMode, setFilterMode] = useState<'all' | 'blukey'>('all');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [savedProfiles, setSavedProfiles] = useState<SavedMachineProfile[]>(() =>
    ProfileStorage.getProfiles()
  );
  const [activeProfile, setActiveProfile] = useState<SavedMachineProfile | null>(() =>
    ProfileStorage.getActiveProfile()
  );
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [customName, setCustomName] = useState('');
  const [serialNumberInput, setSerialNumberInput] = useState('');
  const [supportNotesInput, setSupportNotesInput] = useState('');
  const [hardwareModelInput, setHardwareModelInput] = useState<BluKeyHardwareModelId>('blukey_pulse');
  const [copiedSupportRegistry, setCopiedSupportRegistry] = useState(false);
  const [applianceMode, setApplianceMode] = useState<'washer' | 'dryer'>(() =>
    activeProfile?.applianceType === 'dryer' ? 'dryer' : 'washer'
  );
  const [selectedCycleOpcode, setSelectedCycleOpcode] = useState<string>('0x0218');
  const [showRegisters, setShowRegisters] = useState<boolean>(false);

  // Command execution & 168-byte authorized session state
  const [provisioningSource, setProvisioningSource] = useState<
    'operator_proxy' | 'custom_backend' | 'manual_entry'
  >('operator_proxy');
  const [signedTokenHex, setSignedTokenHex] = useState<string>('');
  const [signingEndpointUrl, setSigningEndpointUrl] = useState<string>(
    'https://api.payrange.com/operator/v1/sessions'
  );
  const [maxAgeHours, setMaxAgeHours] = useState<TokenReplayWindowHours>(24);
  const [hardwareGeneration, setHardwareGeneration] =
    useState<TokenHardwareGeneration>('gen2');
  const [expectedFingerprintHex, setExpectedFingerprintHex] = useState<string>('');
  const [parsed168Token, setParsed168Token] = useState<ParsedToken168Result | null>(null);
  const [isFetchingSession, setIsFetchingSession] = useState(false);
  const [sessionFetchError, setSessionFetchError] = useState<string | null>(null);
  const [lastSessionFetchInfo, setLastSessionFetchInfo] = useState<string | null>(null);
  const [selectedWriteTarget, setSelectedWriteTarget] = useState<string>('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [steps, setSteps] = useState<ActivationStep[]>([]);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);
  const [copiedNonce, setCopiedNonce] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep selected device aligned with connected or first discovered device
  useEffect(() => {
    if (connectedDevice) {
      setSelectedDeviceId(connectedDevice.id);
      if (connectedDevice.applianceType === 'dryer' || connectedDevice.applianceType === 'washer') {
        setApplianceMode(connectedDevice.applianceType);
      }
    } else if (!selectedDeviceId && discoveredDevices.length > 0) {
      setSelectedDeviceId(discoveredDevices[0].id);
    }
  }, [connectedDevice, discoveredDevices, selectedDeviceId]);

  const selectedDevice: ScannedBleDevice | null = useMemo(() => {
    if (selectedDeviceId) {
      return discoveredDevices.find((d) => d.id === selectedDeviceId) || connectedDevice || null;
    }
    return connectedDevice || discoveredDevices[0] || null;
  }, [connectedDevice, discoveredDevices, selectedDeviceId]);

  // Sync nickname editor when selected device changes
  useEffect(() => {
    if (!selectedDevice) return;
    const matched = savedProfiles.find(
      (p) =>
        p.bleDeviceId === selectedDevice.id ||
        (selectedDevice.macAddress && p.macAddress === selectedDevice.macAddress)
    );
    if (matched) {
      setCustomName(matched.customName);
      setSerialNumberInput(
        selectedDevice.serialNumber ||
          (matched.serialNumber && matched.serialNumber !== 'Not Exposed' ? matched.serialNumber : '')
      );
      setSupportNotesInput(matched.supportNotes || '');
      setHardwareModelInput(matched.hardwareModel || 'blukey_pulse');
      setActiveProfile(matched);
      if (matched.applianceType === 'dryer' || matched.applianceType === 'washer') {
        setApplianceMode(matched.applianceType);
      }
    } else {
      setCustomName(
        selectedDevice.name && selectedDevice.name !== 'Unnamed Bluetooth Device'
          ? selectedDevice.name
          : applianceMode === 'dryer'
          ? 'PayRange Dryer (BluKey)'
          : 'PayRange Washer (BluKey)'
      );
      setSerialNumberInput(selectedDevice.serialNumber || '');
      setSupportNotesInput('');
      setHardwareModelInput('blukey_pulse');
    }
  }, [selectedDevice?.id, selectedDevice?.connected, selectedDevice?.serialNumber]);

  // Sort discovered devices: connected first, then strongest RSSI
  const sortedDevices = useMemo(() => {
    return [...discoveredDevices].sort((a, b) => {
      if (a.connected !== b.connected) return a.connected ? -1 : 1;
      return (b.rssi ?? -999) - (a.rssi ?? -999);
    });
  }, [discoveredDevices]);

  // Cycles resolved cleanly from real capability vector -> active profile -> defaults
  const availableCycles = useMemo(
    () =>
      resolveMachineCycles({
        capabilityHex: connectedDevice?.capabilityHex || selectedDevice?.capabilityHex,
        activeProfile,
        applianceType: applianceMode,
      }),
    [connectedDevice?.capabilityHex, selectedDevice?.capabilityHex, activeProfile, applianceMode]
  );

  useEffect(() => {
    if (availableCycles.length > 0 && !availableCycles.some((c) => c.opcode === selectedCycleOpcode)) {
      setSelectedCycleOpcode(availableCycles[0].opcode);
    }
  }, [availableCycles, selectedCycleOpcode]);

  const selectedCycle =
    availableCycles.find((c) => c.opcode === selectedCycleOpcode) || availableCycles[0];

  // Discovered writable GATT characteristics
  const writableCharacteristics = useMemo(() => {
    const list: { key: string; serviceUuid: string; charUuid: string; label: string }[] = [];
    for (const svc of services) {
      for (const ch of svc.characteristics) {
        if (ch.properties.write || ch.properties.writeWithoutResponse) {
          list.push({
            key: `${svc.uuid}::${ch.uuid}`,
            serviceUuid: svc.uuid,
            charUuid: ch.uuid,
            label: `${ch.label} (${ch.uuid.slice(0, 8).toUpperCase()})`,
          });
        }
      }
    }
    return list;
  }, [services]);

  useEffect(() => {
    if (writableCharacteristics.length === 0) {
      setSelectedWriteTarget('');
      return;
    }
    const blukeyCmd = writableCharacteristics.find((c) => {
      const norm = normalizeUuid(c.charUuid);
      return norm === BLE_UUIDS.COMMAND_ACTIVATION || norm === BLE_UUIDS.COMMAND_ACTIVATION_ALT;
    });
    if (blukeyCmd) {
      setSelectedWriteTarget(blukeyCmd.key);
    } else if (!writableCharacteristics.some((c) => c.key === selectedWriteTarget)) {
      setSelectedWriteTarget(writableCharacteristics[0].key);
    }
  }, [writableCharacteristics, selectedWriteTarget]);

  const handleScanAndConnect = async () => {
    laundryAudio.playClick();
    setNotice(null);
    const dev = await scanForDevice(filterMode);
    if (dev) {
      setSelectedDeviceId(dev.id);
      const ok = await connectDevice(dev.id);
      if (ok) {
        laundryAudio.playReconnectSuccess();
        setNotice({
          type: 'success',
          title: `Connected to ${dev.name}`,
          message: 'Real Bluetooth services discovered. Choose your cycle below or save this machine to your list.',
        });
      }
    }
  };

  const handleConnectExisting = async (deviceId: string) => {
    laundryAudio.playClick();
    setSelectedDeviceId(deviceId);
    setNotice(null);
    const ok = await connectDevice(deviceId);
    if (ok) {
      laundryAudio.playReconnectSuccess();
    }
  };

  const handleSaveCurrentProfile = () => {
    if (!selectedDevice) return;
    laundryAudio.playClick();
    const profile = buildMachineProfile({
      device: selectedDevice,
      customName,
      applianceType: applianceMode,
      hardwareModel: hardwareModelInput,
      discoveredServiceUuids: services.map((s) => s.uuid),
      cycles: availableCycles,
      serialNumberOverride: serialNumberInput,
      supportNotes: supportNotesInput,
    });
    const updated = ProfileStorage.saveProfile(profile);
    ProfileStorage.setActiveProfileId(profile.id);
    setSavedProfiles(updated);
    setActiveProfile(profile);
    setShowProfileEditor(false);
    setNotice({
      type: 'success',
      title: 'BluKey Profile Saved for PayRange Support',
      message: `"${profile.customName}" (Serial: ${profile.serialNumber || 'Not Exposed'}, MAC: ${profile.macAddress}) is saved locally.`,
    });
  };

  const handleDeleteProfile = (id: string) => {
    laundryAudio.playClick();
    const updated = ProfileStorage.deleteProfile(id);
    setSavedProfiles(updated);
    if (activeProfile?.id === id) {
      const nextActive = updated[0] || null;
      ProfileStorage.setActiveProfileId(nextActive?.id || null);
      setActiveProfile(nextActive);
    }
  };

  const handleExportProfiles = () => {
    const bundle = buildPayRangeSupportJsonBundle(savedProfiles);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payrange_blukey_registry_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopySupportRegistry = async () => {
    try {
      await navigator.clipboard.writeText(buildPayRangeSupportTextExport(savedProfiles));
      setCopiedSupportRegistry(true);
      setTimeout(() => setCopiedSupportRegistry(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleImportProfiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '[]'));
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.devices)
          ? parsed.devices
          : [parsed];
        let latest = savedProfiles;
        let importedCount = 0;
        for (const item of list) {
          if (item && item.customName) {
            const normalized: SavedMachineProfile = {
              ...item,
              id:
                item.id ||
                `profile-${String(item.macAddress || item.customName)
                  .replace(/[^a-zA-Z0-9_-]/g, '')
                  .toLowerCase()}`,
              localName: item.localName || item.customName,
              supportedCycles: Array.isArray(item.supportedCycles) ? item.supportedCycles : [],
              watchdogLimitSeconds: typeof item.watchdogLimitSeconds === 'number' ? item.watchdogLimitSeconds : 10.56,
              lastConnectedAt: item.lastConnectedAt || new Date().toISOString(),
            };
            latest = ProfileStorage.saveProfile(normalized);
            importedCount += 1;
          }
        }
        setSavedProfiles(latest);
        setNotice({
          type: 'success',
          title: 'BluKey Profiles Imported',
          message: `Imported ${importedCount} saved BluKey profile(s).`,
        });
      } catch {
        setNotice({
          type: 'error',
          title: 'Import Failed',
          message: 'Please select a valid machine profiles JSON file.',
        });
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleCopyNonce = async () => {
    if (!connectedDevice?.sessionNonceHex) return;
    try {
      await navigator.clipboard.writeText(connectedDevice.sessionNonceHex);
      setCopiedNonce(true);
      setTimeout(() => setCopiedNonce(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleExecuteActivation = async () => {
    if (!connectedDevice || !connectedDevice.connected) {
      setNotice({
        type: 'error',
        title: 'No Machine Connected',
        message: 'Tap "Scan & Connect" in Step 1 first to link to a real Bluetooth machine.',
      });
      return;
    }

    if (!selectedWriteTarget) {
      setNotice({
        type: 'error',
        title: 'No Writable Characteristic Available',
        message: 'This connected device did not expose a writable GATT characteristic. Open BLE Inspector to inspect its services.',
      });
      return;
    }

    const [targetServiceUuid, targetCharUuid] = selectedWriteTarget.split('::');
    laundryAudio.playClick();
    setIsExecuting(true);
    setNotice(null);

    setSteps([
      { label: '1. Verify active Bluetooth link', status: 'running' },
      { label: '2. Read live status & nonce', status: 'idle' },
      { label: '3. Prepare authorized payload', status: 'idle' },
      { label: '4. Write command to machine', status: 'idle' },
    ]);

    const updateStep = (idx: number, patch: Partial<ActivationStep>) => {
      setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
    };

    try {
      if (!connectedDevice.rawDevice?.gatt?.connected) {
        updateStep(0, { status: 'error', detail: 'Disconnected' });
        throw new Error('Bluetooth link dropped. Reconnect and try again.');
      }
      updateStep(0, { status: 'done', detail: connectedDevice.name });

      updateStep(1, { status: 'running' });
      let freshNonce = connectedDevice.sessionNonceHex || '';
      if (connectedDevice.hasPayRangeService) {
        const nonceRes = await readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.SESSION_NONCE);
        if (nonceRes?.hex) freshNonce = nonceRes.hex;
        await readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.MACHINE_STATUS);
        updateStep(1, {
          status: 'done',
          detail: freshNonce ? `0x${freshNonce.slice(0, 12)}...` : 'Status refreshed',
        });
      } else {
        updateStep(1, { status: 'done', detail: 'Direct BLE controller' });
      }

      updateStep(2, { status: 'running' });
      let rawTokenToDispatch = signedTokenHex.trim();

      if (!rawTokenToDispatch && provisioningSource !== 'manual_entry') {
        const fetched = await fetchAuthorizedSessionToken(freshNonce);
        if (!fetched) {
          updateStep(2, { status: 'error', detail: 'Session fetch failed' });
          throw new Error('Could not obtain an authorized 168-byte session token from the Operator API.');
        }
        rawTokenToDispatch = fetched;
      }

      if (!rawTokenToDispatch) {
        updateStep(2, { status: 'error', detail: 'Token required' });
        throw new Error(
          'Fetch a 168-byte session token via the Operator Proxy / Custom Backend or paste an authorized Hex/Base64 token.'
        );
      }

      const preflightToken = parseAndValidateToken168(rawTokenToDispatch, {
        maxAgeHours,
        hardwareGeneration,
        expectedFingerprintHex:
          expectedFingerprintHex || connectedDevice.systemIdHex || activeProfile?.systemId || null,
      });

      if (!preflightToken.safeToDispatch) {
        const firstViolation = preflightToken.checks.find((c) => c.status === 'violation');
        updateStep(2, { status: 'error', detail: `${preflightToken.violationCount} violation(s)` });
        throw new Error(
          `Pre-flight 168-byte token gate blocked dispatch: ${
            firstViolation ? `${firstViolation.title} — ${firstViolation.remediation}` : 'Resolve all protocol violations first.'
          }`
        );
      }

      const normalized = normalizeTokenInputToHex(rawTokenToDispatch);
      const payloadBytes = hexToUint8Array(normalized.hex);
      updateStep(2, { status: 'done', detail: `${payloadBytes.byteLength} bytes validated` });

      updateStep(3, { status: 'running' });
      const writeResult = await writeCharacteristic(targetServiceUuid, targetCharUuid, payloadBytes, true);
      if (!writeResult.ok) {
        updateStep(3, { status: 'error', detail: writeResult.error || 'Write rejected' });
        throw new Error(writeResult.error || 'Bluetooth device rejected the write command.');
      }
      updateStep(3, { status: 'done', detail: 'Hardware ACK' });

      if (connectedDevice.hasPayRangeService) {
        await readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.MACHINE_STATUS);
      }

      laundryAudio.playStartChime();
      setNotice({
        type: 'success',
        title: '168-Byte Session Token Acknowledged',
        message: `Dispatched ${payloadBytes.byteLength} verified bytes to ${connectedDevice.name} (${targetCharUuid.slice(0, 8).toUpperCase()}).`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        title: 'Activation Did Not Complete',
        message: err?.message || 'Unexpected Bluetooth error.',
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const defaultTargetFingerprint =
    connectedDevice?.systemIdHex || activeProfile?.systemId || '483B00FEFFE8797C';

  const fetchAuthorizedSessionToken = async (overrideNonceHex?: string): Promise<string | null> => {
    setIsFetchingSession(true);
    setSessionFetchError(null);
    setLastSessionFetchInfo(null);

    try {
      const mode =
        provisioningSource === 'custom_backend' ? 'custom_backend' : 'operator_proxy';

      if (mode === 'custom_backend') {
        const check = validateCustomOperatorBackendUrl(signingEndpointUrl);
        if (!check.valid) {
          setSessionFetchError(check.error || 'Enter a valid HTTPS Operator backend URL.');
          return null;
        }
      }

      const resp = await fetch('/api/payrange/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          customEndpointUrl: mode === 'custom_backend' ? signingEndpointUrl.trim() : undefined,
          deviceId:
            connectedDevice?.id ||
            activeProfile?.id ||
            expectedFingerprintHex ||
            defaultTargetFingerprint,
          machineId: activeProfile?.id || connectedDevice?.name || 'blukey-machine',
          systemIdHex:
            connectedDevice?.systemIdHex ||
            activeProfile?.systemId ||
            expectedFingerprintHex ||
            defaultTargetFingerprint,
          serialNumber: connectedDevice?.serialNumber || activeProfile?.serialNumber || undefined,
          hardwareModel: activeProfile?.hardwareModel || 'blukey_pulse',
          cycleOpcode: selectedCycle?.opcode || '0x0218',
          cycleName: selectedCycle?.name || 'Normal Wash',
          sessionNonceHex: overrideNonceHex || connectedDevice?.sessionNonceHex || undefined,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg =
          (data as { error?: string })?.error ||
          `Session proxy returned HTTP ${resp.status}.`;
        setSessionFetchError(errMsg);
        return null;
      }

      const fetchedHex = String(
        (data as { normalizedHex?: string; tokenRaw?: string }).normalizedHex ||
          (data as { tokenRaw?: string }).tokenRaw ||
          ''
      );
      if (!fetchedHex) {
        setSessionFetchError('Session proxy returned an empty token.');
        return null;
      }

      setSignedTokenHex(fetchedHex);
      setLastSessionFetchInfo(
        `Fetched ${(data as { byteLength?: number }).byteLength ?? 0}B token from ${
          (data as { endpointHost?: string }).endpointHost || 'Operator API'
        }`
      );
      return fetchedHex;
    } catch (err: unknown) {
      setSessionFetchError(
        err instanceof Error ? err.message : 'Unable to reach server session proxy.'
      );
      return null;
    } finally {
      setIsFetchingSession(false);
    }
  };

  const trackedDevice = connectedDevice || selectedDevice;
  const rssiMetrics =
    trackedDevice && trackedDevice.rssi !== null
      ? getRssiMetrics(trackedDevice.rssi, trackedDevice.txPower)
      : null;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Platform / Beacio / Error Banner */}
      <BlePlatformBanner onOpenSwiftTab={onOpenIntegrationTab} />

      {/* Inline Status Notification */}
      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-start justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-950/45 border-emerald-500/45 text-emerald-100'
              : notice.type === 'error'
              ? 'bg-rose-950/45 border-rose-500/45 text-rose-100'
              : 'bg-blue-950/45 border-blue-500/45 text-blue-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-bold text-white">{notice.title}</p>
              <p className="text-xs opacity-90 mt-0.5">{notice.message}</p>
            </div>
          </div>
          <button
            onClick={() => setNotice(null)}
            className="text-xs px-2 py-1 rounded-lg bg-slate-900/70 hover:bg-slate-800 text-slate-300"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* STEP 1: Unified Scan, Proximity & Machine Picker */}
      <section className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`h-11 w-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                connectedDevice
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
              }`}
            >
              {connectedDevice ? (
                <BluetoothConnected className="w-6 h-6" />
              ) : (
                <Bluetooth className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-extrabold text-white">
                  1. Connect Your Machine
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    connectedDevice
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  {connectedDevice ? `Connected: ${connectedDevice.name}` : 'Ready to Scan'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Scan nearby Bluetooth devices, check live RSSI proximity, and save your machines for fast access.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleScanAndConnect}
              disabled={isScanning || isConnecting || !env.hasWebBluetooth}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-sm shadow-lg shadow-blue-600/25 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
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
                  : connectedDevice
                  ? 'Scan Another'
                  : 'Scan & Connect'}
              </span>
            </button>

            {env.hasRequestLEScan && (
              <button
                onClick={() => (isLiveLeScanning ? stopLiveLeScan() : startLiveLeScan(filterMode))}
                className={`px-3.5 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-1.5 border transition-colors ${
                  isLiveLeScanning
                    ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-200'
                    : 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200 hover:bg-cyan-900/60'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${isLiveLeScanning ? 'animate-pulse text-emerald-400' : 'text-cyan-400'}`} />
                <span>{isLiveLeScanning ? 'Stop Radar' : 'RSSI Radar'}</span>
              </button>
            )}

            {connectedDevice && (
              <button
                onClick={disconnectDevice}
                className="px-3.5 py-2.5 rounded-2xl bg-slate-800 hover:bg-rose-950/70 hover:text-rose-200 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Filter + Paired Devices Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                filterMode === 'all'
                  ? 'bg-blue-600/25 text-blue-200 border border-blue-500/40'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              All Bluetooth Devices
            </button>
            <button
              onClick={() => setFilterMode('blukey')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                filterMode === 'blukey'
                  ? 'bg-cyan-600/25 text-cyan-200 border border-cyan-500/40'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              PayRange / BluKey Only
            </button>
          </div>

          <div className="flex items-center gap-2">
            {env.hasGetDevices && (
              <button
                onClick={() => refreshPairedDevices()}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3 text-cyan-400" />
                <span>Paired</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportProfiles}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold flex items-center gap-1"
            >
              <Upload className="w-3 h-3 text-cyan-400" />
              <span>Import</span>
            </button>
            {savedProfiles.length > 0 && (
              <>
                <button
                  onClick={handleCopySupportRegistry}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-cyan-300 font-semibold flex items-center gap-1"
                >
                  {copiedSupportRegistry ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 text-cyan-400" />
                  )}
                  <span>{copiedSupportRegistry ? 'Copied Support List' : 'Copy Support List'}</span>
                </button>
                <button
                  onClick={handleExportProfiles}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold flex items-center gap-1"
                >
                  <Download className="w-3 h-3 text-blue-400" />
                  <span>Export Support JSON</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live RSSI Signal Proximity Card (appears when a device is selected or connected) */}
        {trackedDevice && (
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <SignalBars rssi={trackedDevice.rssi} txPower={trackedDevice.txPower} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white truncate">{trackedDevice.name}</span>
                    <span className={`text-xs font-mono font-bold ${rssiMetrics ? rssiMetrics.textColor : 'text-slate-500'}`}>
                      {rssiMetrics ? `${rssiMetrics.rssi} dBm • ${rssiMetrics.tier} (${rssiMetrics.distanceLabel})` : 'RSSI standby'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {rssiMetrics
                      ? rssiMetrics.guidance
                      : trackedDevice.rssiWatchError || 'Tap Track RSSI to measure distance as you move closer to the machine.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                <button
                  onClick={() =>
                    trackedDevice.isWatchingAdvertisements
                      ? stopRssiWatch(trackedDevice.id)
                      : startRssiWatch(trackedDevice.id)
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
                    trackedDevice.isWatchingAdvertisements
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Signal className="w-3.5 h-3.5" />
                  <span>{trackedDevice.isWatchingAdvertisements ? 'Stop RSSI' : 'Track RSSI'}</span>
                </button>

                {connectedDevice && env.hasBeacioBackgroundSync && (
                  <button
                    onClick={() => enableBeacioBackgroundSync(connectedDevice.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
                      isBackgroundSyncActive
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-indigo-950/60 border-indigo-500/40 text-indigo-200 hover:bg-indigo-900/60'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isBackgroundSyncActive ? 'BG Active' : 'Keep Alive'}</span>
                  </button>
                )}

                <button
                  onClick={() => setShowProfileEditor((v) => !v)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Machine</span>
                </button>
              </div>
            </div>

            {trackedDevice.rssiHistory.length >= 2 && (
              <RssiSparkline history={trackedDevice.rssiHistory} txPower={trackedDevice.txPower} />
            )}

            {/* Quick Inline Profile Save Drawer (Captures Serial Number, Hardware Model & Support Notes for PayRange Support) */}
            {showProfileEditor && (
              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Machine nickname (e.g., Washer #2)"
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="text"
                    value={serialNumberInput}
                    onChange={(e) => setSerialNumberInput(e.target.value)}
                    placeholder="BluKey Serial Number (2A25 / sticker)"
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <select
                    aria-label="BluKey Hardware Model"
                    value={hardwareModelInput}
                    onChange={(e) => setHardwareModelInput(e.target.value as BluKeyHardwareModelId)}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="blukey_pulse">BluKey Pulse (Laundry Relay)</option>
                    <option value="blukey_plus_mdb">BluKey Plus / Select (MDB L2/L3)</option>
                  </select>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={supportNotesInput}
                    onChange={(e) => setSupportNotesInput(e.target.value)}
                    placeholder="Notes for PayRange Support (location, machine model, issue)..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    onClick={handleSaveCurrentProfile}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save BluKey Profile</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Discovered Nearby Devices & Saved Profiles */}
        {(sortedDevices.length > 0 || savedProfiles.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sortedDevices.map((dev) => {
              const isBusy = isConnecting && connectingDeviceId === dev.id;
              const devMetrics = dev.rssi !== null ? getRssiMetrics(dev.rssi, dev.txPower) : null;
              return (
                <div
                  key={dev.id}
                  onClick={() => setSelectedDeviceId(dev.id)}
                  className={`p-3.5 rounded-2xl border cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                    dev.connected
                      ? 'bg-emerald-950/25 border-emerald-500/45'
                      : selectedDevice?.id === dev.id
                      ? 'bg-blue-950/25 border-blue-500/45'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-white truncate">{dev.name}</span>
                      {dev.hasPayRangeService && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300">
                          BluKey
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 truncate">
                      {dev.macAddress || dev.id}
                      {devMetrics ? ` • ${devMetrics.rssi} dBm` : ''}
                    </p>
                  </div>

                  {dev.connected ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold flex-shrink-0">
                      Connected
                    </span>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConnectExisting(dev.id);
                      }}
                      disabled={isConnecting}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex-shrink-0 disabled:opacity-50"
                    >
                      {isBusy ? 'Connecting...' : 'Connect'}
                    </button>
                  )}
                </div>
              );
            })}

            {savedProfiles.map((prof) => {
              const isSelected = activeProfile?.id === prof.id;
              return (
                <div
                  key={prof.id}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-cyan-950/25 border-cyan-500/40'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <button
                    onClick={() => {
                      ProfileStorage.setActiveProfileId(prof.id);
                      setActiveProfile(prof);
                      if (prof.applianceType === 'dryer' || prof.applianceType === 'washer') {
                        setApplianceMode(prof.applianceType);
                      }
                    }}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                  >
                    <div
                      className={`p-2 rounded-xl flex-shrink-0 ${
                        prof.applianceType === 'dryer'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-blue-500/15 text-cyan-400'
                      }`}
                    >
                      {prof.applianceType === 'dryer' ? (
                        <Flame className="w-4 h-4" />
                      ) : (
                        <Droplets className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{prof.customName}</p>
                      <p className="text-[11px] font-mono text-slate-400 truncate">
                        SN: {prof.serialNumber || 'Unset'} • {prof.macAddress}
                      </p>
                    </div>
                  </button>
                  <button
                    onClick={() => handleDeleteProfile(prof.id)}
                    aria-label={`Delete saved profile ${prof.customName}`}
                    className="p-2 rounded-xl bg-slate-900 hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 border border-slate-800"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Live GATT Registers (when connected) */}
        {connectedDevice && (
          <div className="pt-2 border-t border-slate-800/80">
            <button
              onClick={() => setShowRegisters((v) => !v)}
              aria-expanded={showRegisters}
              className="text-xs font-semibold text-slate-400 hover:text-slate-200 flex items-center gap-1.5"
            >
              {showRegisters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>
                Hardware Registers ({services.length} service{services.length === 1 ? '' : 's'} discovered)
              </span>
            </button>

            {showRegisters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-3">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <span className="text-[10px] text-slate-500 uppercase block">Serial (2A25)</span>
                  <p className="font-mono text-amber-300 mt-1 truncate">
                    {connectedDevice.serialNumber || 'Not exposed (use sticker)'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 uppercase">
                    <span>Status (A87988B9)</span>
                    {connectedDevice.hasPayRangeService && (
                      <button
                        onClick={() => readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.MACHINE_STATUS)}
                        className="text-cyan-400 hover:text-cyan-300"
                      >
                        Read
                      </button>
                    )}
                  </div>
                  <p className="font-mono text-emerald-300 mt-1 truncate">
                    {connectedDevice.machineStatusHex ? `0x${connectedDevice.machineStatusHex}` : '--'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 uppercase">
                    <span>Nonce (18CDA784)</span>
                    {connectedDevice.hasPayRangeService && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => readCharacteristic(BLE_UUIDS.APP_SERVICE, BLE_UUIDS.SESSION_NONCE)}
                          className="text-cyan-400 hover:text-cyan-300"
                        >
                          Read
                        </button>
                        {connectedDevice.sessionNonceHex && (
                          <button
                            onClick={handleCopyNonce}
                            aria-label="Copy session nonce"
                            className="text-slate-400 hover:text-white"
                          >
                            {copiedNonce ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="font-mono text-cyan-300 mt-1 truncate">
                    {connectedDevice.sessionNonceHex ? `0x${connectedDevice.sessionNonceHex}` : '--'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <span className="text-[10px] text-slate-500 uppercase block">Interlock (FDD6B4D3)</span>
                  <p className="font-mono text-indigo-300 mt-1 truncate">
                    {connectedDevice.interlockHex ? `0x${connectedDevice.interlockHex}` : '--'}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* STEP 2 & STEP 3 Side-by-Side on Desktop, Stacked on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* STEP 2: Cycle Picker */}
        <section className="lg:col-span-6 p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">2. Choose Cycle</h2>
              <p className="text-xs text-slate-400">Pick washer or dryer setting</p>
            </div>
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setApplianceMode('washer')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  applianceMode === 'washer'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Droplets className="w-3.5 h-3.5" />
                <span>Washer</span>
              </button>
              <button
                onClick={() => setApplianceMode('dryer')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  applianceMode === 'dryer'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Dryer</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {availableCycles.map((cycle) => {
              const isSelected = selectedCycle?.opcode === cycle.opcode;
              return (
                <button
                  key={cycle.opcode}
                  onClick={() => {
                    laundryAudio.playClick();
                    setSelectedCycleOpcode(cycle.opcode);
                  }}
                  className={`w-full p-3.5 rounded-2xl text-left border transition-all flex items-center justify-between gap-3 ${
                    isSelected
                      ? applianceMode === 'dryer'
                        ? 'bg-amber-500/15 border-amber-500 ring-1 ring-amber-400/35'
                        : 'bg-blue-600/20 border-cyan-400 ring-1 ring-cyan-400/35'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">{cycle.name}</p>
                    <p className="text-xs font-semibold text-cyan-300 mt-0.5">{cycle.inventoryItem}</p>
                    <p className="text-[11px] text-slate-400">
                      {cycle.waterOrHeat} • {cycle.defaultDurationMinutes} min
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 flex-shrink-0">
                    {cycle.opcode}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* STEP 3: Start Machine (Authorized 168-Byte Session Provisioning & Dispatch) */}
        <section className="lg:col-span-6 p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-white">3. Start Machine</h2>
                  <p className="text-xs text-slate-400">Authorized 168-byte BF03260C dispatch</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px]">
                {(
                  [
                    { id: 'operator_proxy', label: 'Operator Proxy', icon: ShieldCheck },
                    { id: 'custom_backend', label: 'Custom HTTPS', icon: Globe },
                    { id: 'manual_entry', label: 'Manual Entry', icon: KeyRound },
                  ] as const
                ).map((src) => {
                  const Icon = src.icon;
                  const active = provisioningSource === src.id;
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setProvisioningSource(src.id);
                        setSessionFetchError(null);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1 transition-colors ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{src.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {connectedDevice && writableCharacteristics.length > 0 && (
              <div className="space-y-1">
                <label htmlFor="target-char-select" className="text-xs font-semibold text-slate-300">
                  Target Characteristic
                </label>
                <select
                  id="target-char-select"
                  value={selectedWriteTarget}
                  onChange={(e) => setSelectedWriteTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-500"
                >
                  {writableCharacteristics.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Session Provisioning Controls (Operator Proxy / Custom External HTTPS Backend) */}
            {provisioningSource !== 'manual_entry' && (
              <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                {provisioningSource === 'operator_proxy' ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-white">
                        Server-Side PayRange Operator Proxy
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Relays via <code className="font-mono text-cyan-300">POST /api/payrange/sessions</code> to{' '}
                        <code className="font-mono text-cyan-300">api.payrange.com</code> using server-held credentials.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchAuthorizedSessionToken()}
                      disabled={isFetchingSession}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 flex-shrink-0 disabled:opacity-50"
                    >
                      {isFetchingSession ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{isFetchingSession ? 'Fetching...' : 'Fetch Session Token'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label
                      htmlFor="operator-api-input"
                      className="text-xs font-semibold text-slate-300 block"
                    >
                      Custom External HTTPS Operator Backend URL
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="operator-api-input"
                        type="url"
                        value={signingEndpointUrl}
                        onChange={(e) => setSigningEndpointUrl(e.target.value)}
                        placeholder="https://api.payrange.com/operator/v1/sessions"
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                      <button
                        type="button"
                        onClick={() => fetchAuthorizedSessionToken()}
                        disabled={isFetchingSession}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 flex-shrink-0 disabled:opacity-50"
                      >
                        {isFetchingSession ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Globe className="w-3.5 h-3.5" />
                        )}
                        <span>{isFetchingSession ? 'Fetching...' : 'Fetch Session Token'}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-500">REST paths:</span>
                      {PAYRANGE_COMMERCIAL_SPECS.api.sessionNonceEndpoints.map((ep) => (
                        <button
                          key={ep}
                          type="button"
                          onClick={() => setSigningEndpointUrl(ep)}
                          className="px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 font-mono text-cyan-300"
                        >
                          {ep.replace('https://api.payrange.com', '')}
                        </button>
                      ))}
                    </div>
                    {signingEndpointUrl.trim() && (() => {
                      const check = validateOperatorEndpointSecurity(signingEndpointUrl);
                      return (
                        <p
                          className={`text-[11px] ${
                            check.valid
                              ? check.isHttps
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {check.message}
                        </p>
                      );
                    })()}
                  </div>
                )}

                {sessionFetchError && (
                  <div className="p-2.5 rounded-xl bg-rose-950/45 border border-rose-500/40 text-[11px] text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0 mt-0.5" />
                    <span className="break-words">{sessionFetchError}</span>
                  </div>
                )}
                {lastSessionFetchInfo && (
                  <div className="p-2.5 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-[11px] text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                    <span>{lastSessionFetchInfo}</span>
                  </div>
                )}
              </div>
            )}

            {/* Shared 168-Byte Protocol Inspector & Pre-Flight Replay Guard */}
            <Token168Inspector
              tokenInput={signedTokenHex}
              onTokenInputChange={setSignedTokenHex}
              maxAgeHours={maxAgeHours}
              onMaxAgeHoursChange={setMaxAgeHours}
              hardwareGeneration={hardwareGeneration}
              onHardwareGenerationChange={setHardwareGeneration}
              expectedFingerprintHex={expectedFingerprintHex}
              onExpectedFingerprintHexChange={setExpectedFingerprintHex}
              defaultDeviceFingerprint={defaultTargetFingerprint}
              compact
              onParsedChange={setParsed168Token}
            />

            {steps.length > 0 && (
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
                {steps.map((st, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      {st.status === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      {st.status === 'running' && <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />}
                      {st.status === 'error' && <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />}
                      {st.status === 'idle' && <span className="w-3.5 h-3.5 rounded-full border border-slate-700 inline-block" />}
                      <span className={st.status === 'error' ? 'text-rose-300' : 'text-slate-200'}>
                        {st.label}
                      </span>
                    </div>
                    {st.detail && (
                      <span className="font-mono text-[10px] text-slate-400 truncate max-w-[140px]">
                        {st.detail}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={handleExecuteActivation}
            disabled={
              !connectedDevice ||
              isExecuting ||
              Boolean(parsed168Token && !parsed168Token.safeToDispatch)
            }
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isExecuting ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
            ) : (
              <Play className="w-5 h-5 fill-current" />
            )}
            <span>
              {isExecuting
                ? 'Writing to BF03260C...'
                : parsed168Token && !parsed168Token.safeToDispatch
                  ? `Blocked (${parsed168Token.violationCount} Violation${parsed168Token.violationCount === 1 ? '' : 's'}) — Resolve Above`
                  : connectedDevice
                    ? `Write to BF03260C · ${selectedCycle?.name || 'Cycle'}`
                    : 'Connect a BluKey Machine Above First'}
            </span>
          </button>
        </section>
      </div>

      {/* STEP 4: Gemini BluKey AI Decoder & PayRange Support Dossier */}
      <GeminiBluKeyAssistant
        savedProfiles={savedProfiles}
        activeProfile={activeProfile}
        selectedCycle={selectedCycle}
        applianceMode={applianceMode}
      />
    </div>
  );
};
import { composeSessionFrame, parseTransactionConfirmation } from '../data/sessionFrameComposer';

// Mode: "Local Frame Composer" — offline fallback when the Operator API is unreachable
const frameHex = composeSessionFrame({
  deviceId: connectedDevice.id,
  machineFingerprint: savedProfile.fingerprint, // bytes 160–167 expected by Token168Inspector
  amountCents: selectedCycle.priceCents,
  machineKey: savedProfile.machineKey,
  machineTypeCode: savedProfile.type === 'vending' ? 0xff : 0x00,
});
// frameHex then flows through the existing Token168Inspector pre-flight
// (fresh timestamp, valid delimiter, matching fingerprint all pass)
// before the write to BF03260C, then read back and call
// parseTransactionConfirmation(readback) to confirm dispatch.

