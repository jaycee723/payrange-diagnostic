import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  BLE_UUIDS,
  OPTIONAL_BLE_SERVICES,
  BleEnvironmentInfo,
  LiveGattService,
  LiveGattCharacteristic,
  BleActivityLog,
  ScannedBleDevice,
  detectBleEnvironment,
  normalizeUuid,
  getUuidLabel,
  dataViewToHex,
  dataViewToUtf8,
  parseEui64SystemId,
  parseBluKeyCapabilityMap,
  discoverAllGattServices,
} from '../services/webBluetoothService';
import { BleDisconnectInfo } from '../components/BleConnectionToast';
import { laundryAudio } from '../utils/audioChimes';

export interface BluetoothContextValue {
  env: BleEnvironmentInfo;
  discoveredDevices: ScannedBleDevice[];
  connectedDevice: ScannedBleDevice | null;
  connectedDeviceId: string | null;
  services: LiveGattService[];
  activityLogs: BleActivityLog[];
  isScanning: boolean;
  isLiveLeScanning: boolean;
  isConnecting: boolean;
  connectingDeviceId: string | null;
  isReconnecting: boolean;
  reconnectSuccess: boolean;
  isBackgroundSyncActive: boolean;
  disconnectToast: BleDisconnectInfo | null;
  errorMessage: string | null;
  recheckBleEnvironment: () => BleEnvironmentInfo;
  scanForDevice: (filterMode?: 'all' | 'blukey') => Promise<ScannedBleDevice | null>;
  startLiveLeScan: (filterMode?: 'all' | 'blukey') => Promise<boolean>;
  stopLiveLeScan: () => void;
  enableBeacioBackgroundSync: (deviceId?: string) => Promise<boolean>;
  refreshPairedDevices: () => Promise<number>;
  connectDevice: (deviceId: string) => Promise<boolean>;
  disconnectDevice: () => void;
  reconnectDevice: () => Promise<boolean>;
  startRssiWatch: (deviceId: string) => Promise<boolean>;
  stopRssiWatch: (deviceId: string) => void;
  readCharacteristic: (
    serviceUuid: string,
    charUuid: string
  ) => Promise<{ hex: string; utf8: string; byteLength: number } | null>;
  writeCharacteristic: (
    serviceUuid: string,
    charUuid: string,
    payload: Uint8Array,
    withResponse?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleNotifications: (serviceUuid: string, charUuid: string) => Promise<boolean>;
  clearLogs: () => void;
  clearError: () => void;
  dismissDisconnectToast: () => void;
}

const BluetoothContext = createContext<BluetoothContextValue | null>(null);

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function makeLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createScannedDeviceShell(rawDevice: any): ScannedBleDevice {
  return {
    id: rawDevice.id || `ble-${Math.random().toString(36).slice(2, 9)}`,
    name: rawDevice.name?.trim() || 'Unnamed Bluetooth Device',
    rawDevice,
    connected: Boolean(rawDevice.gatt?.connected),
    rssi: null,
    txPower: null,
    rssiHistory: [],
    isWatchingAdvertisements: false,
    rssiWatchError: null,
    lastSeenAt: formatNowTime(),
    macAddress: null,
    systemIdHex: null,
    serialNumber: null,
    modelNumber: null,
    manufacturerName: null,
    firmwareRevision: null,
    softwareRevision: null,
    capabilityHex: null,
    applianceType: 'unknown',
    machineStatusHex: null,
    sessionNonceHex: null,
    interlockHex: null,
    hasPayRangeService: false,
    discoveredServiceUuids: [],
  };
}

export const BluetoothProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [env, setEnv] = useState<BleEnvironmentInfo>(() => detectBleEnvironment());
  const [discoveredDevices, setDiscoveredDevices] = useState<ScannedBleDevice[]>([]);
  const [connectedDeviceId, setConnectedDeviceId] = useState<string | null>(null);
  const [services, setServices] = useState<LiveGattService[]>([]);
  const [activityLogs, setActivityLogs] = useState<BleActivityLog[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isLiveLeScanning, setIsLiveLeScanning] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectingDeviceId, setConnectingDeviceId] = useState<string | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [reconnectSuccess, setReconnectSuccess] = useState(false);
  const [isBackgroundSyncActive, setIsBackgroundSyncActive] = useState(false);
  const [disconnectToast, setDisconnectToast] = useState<BleDisconnectInfo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Refs to hold mutable runtime state across async BLE callbacks
  const devicesRef = useRef<Map<string, ScannedBleDevice>>(new Map());
  const servicesRef = useRef<LiveGattService[]>([]);
  const watchControllersRef = useRef<Map<string, { controller: AbortController; handler: (ev: any) => void; rawDevice: any }>>(
    new Map()
  );
  const leScanRef = useRef<{ scan: any; target: any; handler: (ev: any) => void } | null>(null);
  const initializedPairedRef = useRef<boolean>(false);
  const disconnectHandlersRef = useRef<Map<string, { rawDevice: any; handler: () => void }>>(new Map());
  const notifyHandlersRef = useRef<Map<string, { charRef: any; handler: (ev: any) => void }>>(new Map());
  const manualDisconnectRef = useRef<boolean>(false);
  const lastDisconnectedIdRef = useRef<string | null>(null);
  const lastRssiLogTimeRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    servicesRef.current = services;
  }, [services]);

  const addLog = useCallback((type: BleActivityLog['type'], message: string, detail?: string) => {
    setActivityLogs((prev) => [
      {
        id: makeLogId(),
        timestamp: formatNowTime(),
        type,
        message,
        detail,
      },
      ...prev.slice(0, 149),
    ]);
  }, []);

  const syncDevicesList = useCallback(() => {
    setDiscoveredDevices(Array.from(devicesRef.current.values()));
  }, []);

  const upsertDevice = useCallback(
    (deviceId: string, updater: (prev: ScannedBleDevice) => ScannedBleDevice) => {
      const existing = devicesRef.current.get(deviceId);
      if (!existing) return;
      const next = updater(existing);
      devicesRef.current.set(deviceId, next);
      syncDevicesList();
    },
    [syncDevicesList]
  );

  const hydrateBluetoothBridge = useCallback(
    (detected: BleEnvironmentInfo) => {
      const navBle = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : null;
      if (!navBle) return;

      if (typeof navBle.getAvailability === 'function') {
        navBle
          .getAvailability()
          .then((available: boolean) => {
            setEnv((prev) => ({ ...prev, adapterAvailable: available }));
          })
          .catch(() => {
            // Ignore if browser restricts getAvailability
          });
      }

      if (!initializedPairedRef.current && typeof navBle.getDevices === 'function') {
        initializedPairedRef.current = true;
        navBle
          .getDevices()
          .then((paired: any[]) => {
            if (!Array.isArray(paired) || paired.length === 0) return;
            for (const rawDevice of paired) {
              if (!rawDevice?.id) continue;
              if (!devicesRef.current.has(rawDevice.id)) {
                devicesRef.current.set(rawDevice.id, createScannedDeviceShell(rawDevice));
              }
            }
            syncDevicesList();
            addLog(
              'info',
              `Loaded ${paired.length} previously paired Bluetooth device(s)${detected.isBeacio ? ' via Beacio Safari' : ''}.`
            );
          })
          .catch(() => {
            // getDevices not permitted or empty
          });
      }
    },
    [addLog, syncDevicesList]
  );

  const recheckBleEnvironment = useCallback((): BleEnvironmentInfo => {
    const detected = detectBleEnvironment();
    setEnv((prev) => {
      const sameCore =
        prev.hasWebBluetooth === detected.hasWebBluetooth &&
        prev.isBeacio === detected.isBeacio &&
        prev.hasBeacioBackgroundSync === detected.hasBeacioBackgroundSync &&
        prev.hasRequestLEScan === detected.hasRequestLEScan &&
        prev.browserLabel === detected.browserLabel;
      if (sameCore) return prev;
      return {
        ...detected,
        adapterAvailable: prev.adapterAvailable,
      };
    });
    if (detected.hasWebBluetooth) {
      hydrateBluetoothBridge(detected);
    }
    return detected;
  }, [hydrateBluetoothBridge]);

  // Detect Bluetooth & Beacio Safari Web Extension (including delayed injection after hydration)
  useEffect(() => {
    const initial = recheckBleEnvironment();
    if (initial.isBeacio) {
      addLog(
        'info',
        'Beacio Safari Web Bluetooth extension detected and ready.',
        initial.hasBeacioBackgroundSync
          ? 'Standard Web Bluetooth + Beacio Background Sync available.'
          : 'Standard Web Bluetooth bridge active in Safari.'
      );
    }

    const timers: number[] = [];
    if (!initial.hasWebBluetooth && typeof window !== 'undefined') {
      for (const delay of [300, 900, 2000, 3500]) {
        const t = window.setTimeout(() => {
          const next = recheckBleEnvironment();
          if (next.isBeacio) {
            addLog('info', 'Beacio Safari extension finished injecting navigator.bluetooth.');
          }
        }, delay);
        timers.push(t);
      }
    }

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        recheckBleEnvironment();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', onFocusOrVisible);
      document.addEventListener('visibilitychange', onFocusOrVisible);
    }

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      if (typeof window !== 'undefined') {
        window.removeEventListener('pageshow', onFocusOrVisible);
        document.removeEventListener('visibilitychange', onFocusOrVisible);
      }
    };
  }, [addLog, recheckBleEnvironment]);

  // Clean up advertisement watchers, LE scan, and notification listeners on unmount
  useEffect(() => {
    return () => {
      if (leScanRef.current) {
        try {
          leScanRef.current.scan?.stop?.();
          leScanRef.current.target?.removeEventListener?.(
            'advertisementreceived',
            leScanRef.current.handler
          );
        } catch {
          // Ignore
        }
        leScanRef.current = null;
      }

      watchControllersRef.current.forEach(({ controller, handler, rawDevice }) => {
        try {
          controller.abort();
          rawDevice.removeEventListener('advertisementreceived', handler);
        } catch {
          // Ignore cleanup errors
        }
      });
      watchControllersRef.current.clear();

      notifyHandlersRef.current.forEach(({ charRef, handler }) => {
        try {
          charRef.removeEventListener('characteristicvaluechanged', handler);
        } catch {
          // Ignore cleanup errors
        }
      });
      notifyHandlersRef.current.clear();

      disconnectHandlersRef.current.forEach(({ rawDevice, handler }) => {
        try {
          rawDevice.removeEventListener('gattserverdisconnected', handler);
        } catch {
          // Ignore cleanup errors
        }
      });
      disconnectHandlersRef.current.clear();
    };
  }, []);

  const stopRssiWatch = useCallback(
    (deviceId: string) => {
      const entry = watchControllersRef.current.get(deviceId);
      if (entry) {
        try {
          entry.controller.abort();
          entry.rawDevice.removeEventListener('advertisementreceived', entry.handler);
        } catch {
          // Ignore
        }
        watchControllersRef.current.delete(deviceId);
      }
      upsertDevice(deviceId, (prev) => ({
        ...prev,
        isWatchingAdvertisements: false,
      }));
    },
    [upsertDevice]
  );

  const startRssiWatch = useCallback(
    async (deviceId: string): Promise<boolean> => {
      const dev = devicesRef.current.get(deviceId);
      if (!dev || !dev.rawDevice) return false;

      // Stop existing watch on this device if any
      stopRssiWatch(deviceId);

      const rawDevice = dev.rawDevice;
      if (typeof rawDevice.watchAdvertisements !== 'function') {
        const msg =
          'Live advertisement RSSI requires Chrome/Edge with Experimental Web Platform Features enabled, or a browser that implements BluetoothDevice.watchAdvertisements(). Connection and GATT profiling still work normally.';
        upsertDevice(deviceId, (prev) => ({
          ...prev,
          isWatchingAdvertisements: false,
          rssiWatchError: msg,
        }));
        addLog('info', `RSSI watch unavailable for ${dev.name}`, msg);
        return false;
      }

      const controller = new AbortController();
      const handler = (event: any) => {
        const incomingRssi = typeof event.rssi === 'number' ? event.rssi : null;
        const incomingTxPower = typeof event.txPower === 'number' ? event.txPower : null;
        if (incomingRssi === null) return;

        upsertDevice(deviceId, (prev) => ({
          ...prev,
          rssi: incomingRssi,
          txPower: incomingTxPower ?? prev.txPower,
          rssiHistory: [...prev.rssiHistory.slice(-19), incomingRssi],
          lastSeenAt: formatNowTime(),
          rssiWatchError: null,
        }));

        const now = Date.now();
        const lastLog = lastRssiLogTimeRef.current.get(deviceId) || 0;
        if (now - lastLog > 3500) {
          lastRssiLogTimeRef.current.set(deviceId, now);
          addLog('rssi', `${dev.name} advertisement RSSI: ${incomingRssi} dBm`);
        }
      };

      rawDevice.addEventListener('advertisementreceived', handler);
      watchControllersRef.current.set(deviceId, { controller, handler, rawDevice });

      try {
        await rawDevice.watchAdvertisements({ signal: controller.signal });
        upsertDevice(deviceId, (prev) => ({
          ...prev,
          isWatchingAdvertisements: true,
          rssiWatchError: null,
        }));
        addLog('rssi', `Started live RSSI advertisement monitoring for ${dev.name}.`);
        return true;
      } catch (err: any) {
        try {
          rawDevice.removeEventListener('advertisementreceived', handler);
        } catch {
          // Ignore
        }
        watchControllersRef.current.delete(deviceId);

        const friendlyReason =
          err?.name === 'NotSupportedError'
            ? 'This browser build does not allow watchAdvertisements() yet. On Chrome/Edge enable chrome://flags/#enable-experimental-web-platform-features for live RSSI packets.'
            : err?.message || 'Unable to start live RSSI watch on this device.';

        upsertDevice(deviceId, (prev) => ({
          ...prev,
          isWatchingAdvertisements: false,
          rssiWatchError: friendlyReason,
        }));
        addLog('info', `RSSI watch not active for ${dev.name}`, friendlyReason);
        return false;
      }
    },
    [addLog, stopRssiWatch, upsertDevice]
  );

  const refreshPairedDevices = useCallback(async (): Promise<number> => {
    const navBle = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : null;
    if (!navBle || typeof navBle.getDevices !== 'function') {
      return 0;
    }
    try {
      const paired: any[] = await navBle.getDevices();
      if (!Array.isArray(paired)) return 0;
      for (const rawDevice of paired) {
        if (!rawDevice?.id) continue;
        if (!devicesRef.current.has(rawDevice.id)) {
          devicesRef.current.set(rawDevice.id, createScannedDeviceShell(rawDevice));
        }
      }
      syncDevicesList();
      addLog('scan', `Refreshed previously authorized Bluetooth devices (${paired.length} found).`);
      return paired.length;
    } catch (err: any) {
      addLog('error', 'Failed to list previously paired devices.', err?.message);
      return 0;
    }
  }, [addLog, syncDevicesList]);

  const stopLiveLeScan = useCallback(() => {
    if (leScanRef.current) {
      try {
        leScanRef.current.scan?.stop?.();
        leScanRef.current.target?.removeEventListener?.(
          'advertisementreceived',
          leScanRef.current.handler
        );
      } catch {
        // Ignore
      }
      leScanRef.current = null;
      addLog('scan', 'Stopped live LE radar RSSI scan.');
    }
    setIsLiveLeScanning(false);
  }, [addLog]);

  const startLiveLeScan = useCallback(
    async (filterMode: 'all' | 'blukey' = 'all'): Promise<boolean> => {
      setErrorMessage(null);
      stopLiveLeScan();

      const navBle = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : null;
      const beacioObj =
        typeof navigator !== 'undefined'
          ? (navigator as any).beacio || (window as any).beacio
          : null;

      const scanTarget =
        typeof navBle?.requestLEScan === 'function'
          ? navBle
          : typeof beacioObj?.requestLEScan === 'function'
          ? beacioObj
          : null;

      if (!scanTarget) {
        const msg =
          'Continuous live LE radar scanning (requestLEScan) is supported in Safari with Beacio or Chrome with Experimental Web Platform Features enabled. Use "Scan Nearby Bluetooth Devices" for standard device pairing.';
        setErrorMessage(msg);
        addLog('info', 'requestLEScan unavailable in this browser', msg);
        return false;
      }

      const handler = (event: any) => {
        const rawDevice = event?.device;
        if (!rawDevice?.id) return;
        const incomingRssi = typeof event.rssi === 'number' ? event.rssi : null;
        const incomingTxPower = typeof event.txPower === 'number' ? event.txPower : null;
        const advName = event.name?.trim() || rawDevice.name?.trim() || 'Unnamed Bluetooth Device';

        const existing = devicesRef.current.get(rawDevice.id);
        if (existing) {
          devicesRef.current.set(rawDevice.id, {
            ...existing,
            name: advName !== 'Unnamed Bluetooth Device' ? advName : existing.name,
            rawDevice,
            rssi: incomingRssi ?? existing.rssi,
            txPower: incomingTxPower ?? existing.txPower,
            rssiHistory:
              incomingRssi !== null
                ? [...existing.rssiHistory.slice(-19), incomingRssi]
                : existing.rssiHistory,
            isWatchingAdvertisements: true,
            lastSeenAt: formatNowTime(),
            rssiWatchError: null,
          });
        } else {
          const shell = createScannedDeviceShell(rawDevice);
          shell.name = advName;
          shell.rssi = incomingRssi;
          shell.txPower = incomingTxPower;
          shell.rssiHistory = incomingRssi !== null ? [incomingRssi] : [];
          shell.isWatchingAdvertisements = true;
          devicesRef.current.set(rawDevice.id, shell);
        }
        syncDevicesList();
      };

      try {
        const options =
          filterMode === 'blukey'
            ? {
                filters: [
                  { services: [BLE_UUIDS.APP_SERVICE] },
                  { namePrefix: 'PayRange' },
                  { namePrefix: 'BluKey' },
                  { namePrefix: 'BK' },
                ],
                keepRepeatedDevices: true,
              }
            : {
                acceptAllAdvertisements: true,
                keepRepeatedDevices: true,
              };

        scanTarget.addEventListener?.('advertisementreceived', handler);
        const scan = await scanTarget.requestLEScan(options);
        leScanRef.current = { scan, target: scanTarget, handler };
        setIsLiveLeScanning(true);
        addLog(
          'scan',
          `Live LE radar scan started${env.isBeacio ? ' (Beacio Safari)' : ''}. Streaming nearby devices & RSSI...`
        );
        return true;
      } catch (err: any) {
        try {
          scanTarget.removeEventListener?.('advertisementreceived', handler);
        } catch {
          // Ignore
        }
        const msg =
          err?.message || 'Unable to start live LE radar scan. Try standard device scan instead.';
        setErrorMessage(msg);
        addLog('error', 'Live LE radar scan failed', msg);
        setIsLiveLeScanning(false);
        return false;
      }
    },
    [addLog, env.isBeacio, stopLiveLeScan, syncDevicesList]
  );

  const enableBeacioBackgroundSync = useCallback(
    async (deviceId?: string): Promise<boolean> => {
      const targetId = deviceId || connectedDeviceId;
      if (!targetId) {
        setErrorMessage('Connect to a Bluetooth device before enabling Beacio Background Sync.');
        return false;
      }
      const beacioObj =
        typeof navigator !== 'undefined'
          ? (navigator as any).beacio || (window as any).beacio
          : null;
      const navBle = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : null;
      const bgSync = beacioObj?.backgroundSync || navBle?.backgroundSync;

      if (!bgSync || typeof bgSync.requestBackgroundConnection !== 'function') {
        const msg =
          'Beacio Background Sync API is only available when running inside iOS Safari with the Beacio extension enabled.';
        setErrorMessage(msg);
        addLog('info', 'Beacio Background Sync unavailable', msg);
        return false;
      }

      try {
        await bgSync.requestBackgroundConnection({ deviceId: targetId });
        setIsBackgroundSyncActive(true);
        addLog(
          'connect',
          'Enabled Beacio Background Connection Keep-Alive for active machine.',
          `Device ID: ${targetId}`
        );
        return true;
      } catch (err: any) {
        const msg = err?.message || 'Beacio Background Connection request was declined or failed.';
        setErrorMessage(msg);
        addLog('error', 'Beacio Background Sync request failed', msg);
        return false;
      }
    },
    [addLog, connectedDeviceId]
  );

  const scanForDevice = useCallback(
    async (filterMode: 'all' | 'blukey' = 'all'): Promise<ScannedBleDevice | null> => {
      setErrorMessage(null);
      const latestEnv = recheckBleEnvironment();
      const navBle = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : null;

      if (!navBle || typeof navBle.requestDevice !== 'function') {
        const msg = latestEnv.isIOS
          ? 'Web Bluetooth is not active in Safari yet. Enable the Beacio Safari extension in Settings → Safari → Extensions → Beacio (or tap the page menu in Safari → Manage Extensions) and grant permission for this site, then tap "Re-check Beacio".'
          : 'Web Bluetooth API is not supported in this browser. Please use Google Chrome, Microsoft Edge, Samsung Internet, or Safari with the Beacio extension.';
        setErrorMessage(msg);
        addLog('error', 'Web Bluetooth API unavailable', msg);
        return null;
      }

      setIsScanning(true);
      addLog(
        'scan',
        filterMode === 'all'
          ? `Opening ${latestEnv.isBeacio ? 'Beacio iOS' : 'OS'} Bluetooth device chooser (All Nearby BLE Devices)...`
          : `Opening ${latestEnv.isBeacio ? 'Beacio iOS' : 'OS'} Bluetooth device chooser (PayRange / BluKey Filter)...`
      );

      try {
        const requestOptions =
          filterMode === 'blukey'
            ? {
                filters: [
                  { services: [BLE_UUIDS.APP_SERVICE] },
                  { namePrefix: 'PayRange' },
                  { namePrefix: 'BluKey' },
                  { namePrefix: 'BK' },
                ],
                optionalServices: OPTIONAL_BLE_SERVICES,
              }
            : {
                acceptAllDevices: true,
                optionalServices: OPTIONAL_BLE_SERVICES,
              };

        const rawDevice = await navBle.requestDevice(requestOptions);
        if (!rawDevice) return null;

        const existing = devicesRef.current.get(rawDevice.id);
        const deviceRecord: ScannedBleDevice = existing
          ? {
              ...existing,
              name: rawDevice.name?.trim() || existing.name,
              rawDevice,
              connected: Boolean(rawDevice.gatt?.connected),
              lastSeenAt: formatNowTime(),
            }
          : createScannedDeviceShell(rawDevice);

        devicesRef.current.set(deviceRecord.id, deviceRecord);
        syncDevicesList();
        addLog(
          'scan',
          `Selected real Bluetooth peripheral: ${deviceRecord.name}`,
          `Device ID: ${deviceRecord.id}`
        );

        // Automatically attempt real-time RSSI watch in the background if supported
        startRssiWatch(deviceRecord.id).catch(() => {});

        return deviceRecord;
      } catch (err: any) {
        const name = err?.name || '';
        if (name === 'NotFoundError') {
          addLog('info', 'Bluetooth device selection was canceled by user.');
          return null;
        }
        if (name === 'SecurityError') {
          const msg =
            'Bluetooth access was blocked by the embedded preview frame (Permissions-Policy). Tap "Open Standalone Tab" above so Safari + Beacio (or Android Chrome) can open the native Bluetooth picker directly.';
          setErrorMessage(msg);
          addLog('error', 'Bluetooth blocked by iframe Permissions-Policy', err?.message);
          return null;
        }
        const msg =
          err?.message ||
          'Bluetooth scan failed. Make sure Bluetooth is turned on and Beacio / browser Bluetooth permissions are allowed.';
        setErrorMessage(msg);
        addLog('error', 'Bluetooth scan error', msg);
        return null;
      } finally {
        setIsScanning(false);
      }
    },
    [addLog, recheckBleEnvironment, startRssiWatch, syncDevicesList]
  );

  const applyDecodedCharacteristicToDevice = useCallback(
    (deviceId: string, charUuid: string, hex: string, utf8: string) => {
      const norm = normalizeUuid(charUuid);
      upsertDevice(deviceId, (prev) => {
        const next = { ...prev, lastSeenAt: formatNowTime() };
        if (norm === BLE_UUIDS.SYSTEM_ID && hex) {
          next.systemIdHex = hex;
          next.macAddress = parseEui64SystemId(hex) || prev.macAddress;
        } else if (norm === BLE_UUIDS.SERIAL_NUMBER && (utf8 || hex)) {
          next.serialNumber = utf8 || hex;
        } else if (norm === BLE_UUIDS.MODEL_NUMBER && (utf8 || hex)) {
          next.modelNumber = utf8 || hex;
        } else if (norm === BLE_UUIDS.MANUFACTURER_NAME && utf8) {
          next.manufacturerName = utf8;
        } else if (norm === BLE_UUIDS.FIRMWARE_REV && utf8) {
          next.firmwareRevision = utf8;
        } else if (norm === BLE_UUIDS.SOFTWARE_REV && utf8) {
          next.softwareRevision = utf8;
        } else if (norm === BLE_UUIDS.CAPABILITY_MAP && hex) {
          next.capabilityHex = hex;
          const parsed = parseBluKeyCapabilityMap(hex);
          next.applianceType = parsed.applianceType;
        } else if (norm === BLE_UUIDS.MACHINE_STATUS && hex) {
          next.machineStatusHex = hex;
        } else if (norm === BLE_UUIDS.SESSION_NONCE && hex) {
          next.sessionNonceHex = hex;
        } else if (norm === BLE_UUIDS.HARDWARE_INTERLOCK && hex) {
          next.interlockHex = hex;
        }
        return next;
      });
    },
    [upsertDevice]
  );

  const attachNotificationListener = useCallback(
    async (deviceId: string, serviceUuid: string, charUuid: string, charRef: any): Promise<boolean> => {
      const key = `${normalizeUuid(serviceUuid)}::${normalizeUuid(charUuid)}`;
      if (notifyHandlersRef.current.has(key)) return true;

      const handler = (event: any) => {
        const val = event?.target?.value as DataView | undefined;
        if (!val) return;
        const hex = dataViewToHex(val);
        const utf8 = dataViewToUtf8(val);
        const ts = formatNowTime();

        setServices((prev) =>
          prev.map((svc) =>
            normalizeUuid(svc.uuid) !== normalizeUuid(serviceUuid)
              ? svc
              : {
                  ...svc,
                  characteristics: svc.characteristics.map((c) =>
                    normalizeUuid(c.uuid) !== normalizeUuid(charUuid)
                      ? c
                      : {
                          ...c,
                          valueHex: hex,
                          valueUtf8: utf8,
                          byteLength: val.byteLength,
                          lastUpdatedAt: ts,
                          isNotifying: true,
                        }
                  ),
                }
          )
        );

        applyDecodedCharacteristicToDevice(deviceId, charUuid, hex, utf8);
        addLog('notify', `Notification on ${getUuidLabel(charUuid)}`, `0x${hex}${utf8 ? ` ("${utf8}")` : ''}`);
      };

      try {
        await charRef.startNotifications();
        charRef.addEventListener('characteristicvaluechanged', handler);
        notifyHandlersRef.current.set(key, { charRef, handler });
        return true;
      } catch {
        return false;
      }
    },
    [addLog, applyDecodedCharacteristicToDevice]
  );

  const connectDevice = useCallback(
    async (deviceId: string): Promise<boolean> => {
      const target = devicesRef.current.get(deviceId);
      if (!target || !target.rawDevice) {
        setErrorMessage('Selected Bluetooth device handle is no longer available. Please scan again.');
        return false;
      }

      setErrorMessage(null);
      setIsConnecting(true);
      setConnectingDeviceId(deviceId);
      manualDisconnectRef.current = false;

      const rawDevice = target.rawDevice;
      addLog('connect', `Connecting to ${target.name}...`, `Device ID: ${deviceId}`);

      try {
        // Detach any old notification listeners from prior connections
        notifyHandlersRef.current.forEach(({ charRef, handler }) => {
          try {
            charRef.removeEventListener('characteristicvaluechanged', handler);
          } catch {
            // Ignore
          }
        });
        notifyHandlersRef.current.clear();

        // Register single gattserverdisconnected listener for this device
        if (!disconnectHandlersRef.current.has(deviceId)) {
          const onDisconnected = () => {
            const latestDev = devicesRef.current.get(deviceId);
            upsertDevice(deviceId, (prev) => ({
              ...prev,
              connected: false,
            }));
            setConnectedDeviceId((curr) => (curr === deviceId ? null : curr));
            setServices([]);

            if (!manualDisconnectRef.current) {
              lastDisconnectedIdRef.current = deviceId;
              laundryAudio.playDisconnectAlert();
              setDisconnectToast({
                visible: true,
                reason:
                  'The Bluetooth GATT connection dropped (device moved out of range, power-cycled, or peripheral idle watchdog closed the link).',
                timestamp: formatNowTime(),
                deviceMac: latestDev?.macAddress || latestDev?.id,
                deviceName: latestDev?.name || 'Bluetooth Peripheral',
                isAutomaticDrop: true,
              });
              addLog('disconnect', `Unexpected BLE disconnect from ${latestDev?.name || deviceId}.`);
            } else {
              addLog('disconnect', `Disconnected from ${latestDev?.name || deviceId}.`);
              manualDisconnectRef.current = false;
            }
          };
          rawDevice.addEventListener('gattserverdisconnected', onDisconnected);
          disconnectHandlersRef.current.set(deviceId, { rawDevice, handler: onDisconnected });
        }

        const server = await rawDevice.gatt.connect();
        addLog('connect', `GATT server connected to ${target.name}. Discovering services...`);

        const primaryServices = await discoverAllGattServices(server);
        const discoveredList: LiveGattService[] = [];
        const discoveredServiceUuids: string[] = [];
        let hasPayRangeService = false;

        let macAddress = target.macAddress;
        let systemIdHex = target.systemIdHex;
        let serialNumber = target.serialNumber;
        let modelNumber = target.modelNumber;
        let manufacturerName = target.manufacturerName;
        let firmwareRevision = target.firmwareRevision;
        let softwareRevision = target.softwareRevision;
        let capabilityHex = target.capabilityHex;
        let applianceType = target.applianceType;
        let machineStatusHex = target.machineStatusHex;
        let sessionNonceHex = target.sessionNonceHex;
        let interlockHex = target.interlockHex;

        for (const svc of primaryServices) {
          const normSvcUuid = normalizeUuid(svc.uuid);
          discoveredServiceUuids.push(normSvcUuid);
          if (normSvcUuid === BLE_UUIDS.APP_SERVICE) {
            hasPayRangeService = true;
          }

          let rawChars: any[] = [];
          try {
            rawChars = await svc.getCharacteristics();
          } catch {
            rawChars = [];
          }

          const liveChars: LiveGattCharacteristic[] = [];
          for (const ch of rawChars) {
            const normCharUuid = normalizeUuid(ch.uuid);
            const props = {
              read: Boolean(ch.properties?.read),
              write: Boolean(ch.properties?.write),
              writeWithoutResponse: Boolean(ch.properties?.writeWithoutResponse),
              notify: Boolean(ch.properties?.notify),
              indicate: Boolean(ch.properties?.indicate),
            };

            let valueHex = '';
            let valueUtf8 = '';
            let byteLength = 0;
            let lastUpdatedAt: string | null = null;
            let isNotifying = false;

            if (props.read) {
              try {
                const dv = await ch.readValue();
                valueHex = dataViewToHex(dv);
                valueUtf8 = dataViewToUtf8(dv);
                byteLength = dv.byteLength;
                lastUpdatedAt = formatNowTime();

                if (normCharUuid === BLE_UUIDS.SYSTEM_ID && valueHex) {
                  systemIdHex = valueHex;
                  macAddress = parseEui64SystemId(valueHex) || macAddress;
                } else if (normCharUuid === BLE_UUIDS.SERIAL_NUMBER && (valueUtf8 || valueHex)) {
                  serialNumber = valueUtf8 || valueHex;
                } else if (normCharUuid === BLE_UUIDS.MODEL_NUMBER && (valueUtf8 || valueHex)) {
                  modelNumber = valueUtf8 || valueHex;
                } else if (normCharUuid === BLE_UUIDS.MANUFACTURER_NAME && valueUtf8) {
                  manufacturerName = valueUtf8;
                } else if (normCharUuid === BLE_UUIDS.FIRMWARE_REV && valueUtf8) {
                  firmwareRevision = valueUtf8;
                } else if (normCharUuid === BLE_UUIDS.SOFTWARE_REV && valueUtf8) {
                  softwareRevision = valueUtf8;
                } else if (normCharUuid === BLE_UUIDS.CAPABILITY_MAP && valueHex) {
                  capabilityHex = valueHex;
                  applianceType = parseBluKeyCapabilityMap(valueHex).applianceType;
                } else if (normCharUuid === BLE_UUIDS.MACHINE_STATUS && valueHex) {
                  machineStatusHex = valueHex;
                } else if (normCharUuid === BLE_UUIDS.SESSION_NONCE && valueHex) {
                  sessionNonceHex = valueHex;
                } else if (normCharUuid === BLE_UUIDS.HARDWARE_INTERLOCK && valueHex) {
                  interlockHex = valueHex;
                }
              } catch {
                // Characteristic may require authentication or reject read — leave unreadable gracefully
              }
            }

            // Auto-subscribe to BluKey status and interlock notifications when present
            if (
              (props.notify || props.indicate) &&
              (normCharUuid === BLE_UUIDS.MACHINE_STATUS || normCharUuid === BLE_UUIDS.HARDWARE_INTERLOCK)
            ) {
              isNotifying = await attachNotificationListener(deviceId, normSvcUuid, normCharUuid, ch);
            }

            liveChars.push({
              uuid: normCharUuid,
              serviceUuid: normSvcUuid,
              label: getUuidLabel(normCharUuid),
              properties: props,
              valueHex,
              valueUtf8,
              byteLength,
              lastUpdatedAt,
              isNotifying,
              rawRef: ch,
            });
          }

          discoveredList.push({
            uuid: normSvcUuid,
            label: getUuidLabel(normSvcUuid),
            isPrimary: Boolean(svc.isPrimary ?? true),
            characteristics: liveChars,
          });
        }

        // Fallback appliance type inference from device name if no capability map was exposed
        if (applianceType === 'unknown') {
          const lowerName = (target.name || '').toLowerCase();
          if (lowerName.includes('dryer')) applianceType = 'dryer';
          else if (lowerName.includes('wash')) applianceType = 'washer';
        }

        upsertDevice(deviceId, (prev) => ({
          ...prev,
          connected: true,
          lastSeenAt: formatNowTime(),
          macAddress,
          systemIdHex,
          serialNumber,
          modelNumber,
          manufacturerName,
          firmwareRevision,
          softwareRevision,
          capabilityHex,
          applianceType,
          machineStatusHex,
          sessionNonceHex,
          interlockHex,
          hasPayRangeService,
          discoveredServiceUuids,
        }));

        setServices(discoveredList);
        setConnectedDeviceId(deviceId);
        setDisconnectToast(null);
        lastDisconnectedIdRef.current = deviceId;

        const totalChars = discoveredList.reduce((acc, s) => acc + s.characteristics.length, 0);
        addLog(
          'connect',
          `Connected & profiled ${target.name}`,
          `${discoveredList.length} GATT service(s), ${totalChars} characteristic(s) discovered.`
        );
        return true;
      } catch (err: any) {
        const msg =
          err?.message ||
          'Failed to connect to GATT server. Ensure the device is powered on, nearby, and not locked by another phone.';
        setErrorMessage(msg);
        addLog('error', `Connection failed for ${target.name}`, msg);
        upsertDevice(deviceId, (prev) => ({ ...prev, connected: false }));
        return false;
      } finally {
        setIsConnecting(false);
        setConnectingDeviceId(null);
      }
    },
    [addLog, attachNotificationListener, upsertDevice]
  );

  const disconnectDevice = useCallback(() => {
    if (!connectedDeviceId) return;
    const dev = devicesRef.current.get(connectedDeviceId);
    manualDisconnectRef.current = true;
    try {
      if (dev?.rawDevice?.gatt?.connected) {
        dev.rawDevice.gatt.disconnect();
      }
    } catch {
      // Ignore
    }
    upsertDevice(connectedDeviceId, (prev) => ({ ...prev, connected: false }));
    setConnectedDeviceId(null);
    setServices([]);
  }, [connectedDeviceId, upsertDevice]);

  const reconnectDevice = useCallback(async (): Promise<boolean> => {
    const targetId = lastDisconnectedIdRef.current || connectedDeviceId || discoveredDevices[0]?.id;
    if (!targetId) {
      setErrorMessage('No previous Bluetooth device found to reconnect. Please scan for a nearby device.');
      return false;
    }
    setIsReconnecting(true);
    const ok = await connectDevice(targetId);
    setIsReconnecting(false);
    if (ok) {
      laundryAudio.playReconnectSuccess();
      setReconnectSuccess(true);
      setTimeout(() => setReconnectSuccess(false), 4000);
    }
    return ok;
  }, [connectDevice, connectedDeviceId, discoveredDevices]);

  const readCharacteristic = useCallback(
    async (
      serviceUuid: string,
      charUuid: string
    ): Promise<{ hex: string; utf8: string; byteLength: number } | null> => {
      const normSvc = normalizeUuid(serviceUuid);
      const normChar = normalizeUuid(charUuid);
      const svc = servicesRef.current.find((s) => normalizeUuid(s.uuid) === normSvc);
      const ch = svc?.characteristics.find((c) => normalizeUuid(c.uuid) === normChar);
      if (!ch?.rawRef) {
        addLog('error', `Characteristic ${charUuid} not found on connected device.`);
        return null;
      }

      try {
        const dv: DataView = await ch.rawRef.readValue();
        const hex = dataViewToHex(dv);
        const utf8 = dataViewToUtf8(dv);
        const ts = formatNowTime();

        setServices((prev) =>
          prev.map((s) =>
            normalizeUuid(s.uuid) !== normSvc
              ? s
              : {
                  ...s,
                  characteristics: s.characteristics.map((c) =>
                    normalizeUuid(c.uuid) !== normChar
                      ? c
                      : {
                          ...c,
                          valueHex: hex,
                          valueUtf8: utf8,
                          byteLength: dv.byteLength,
                          lastUpdatedAt: ts,
                        }
                  ),
                }
          )
        );

        if (connectedDeviceId) {
          applyDecodedCharacteristicToDevice(connectedDeviceId, normChar, hex, utf8);
        }

        addLog('read', `Read ${ch.label}`, `0x${hex || 'EMPTY'}${utf8 ? ` ("${utf8}")` : ''}`);
        return { hex, utf8, byteLength: dv.byteLength };
      } catch (err: any) {
        const msg = err?.message || 'GATT read failed.';
        addLog('error', `Read failed on ${ch.label}`, msg);
        return null;
      }
    },
    [addLog, applyDecodedCharacteristicToDevice, connectedDeviceId]
  );

  const writeCharacteristic = useCallback(
    async (
      serviceUuid: string,
      charUuid: string,
      payload: Uint8Array,
      withResponse = true
    ): Promise<{ ok: boolean; error?: string }> => {
      const normSvc = normalizeUuid(serviceUuid);
      const normChar = normalizeUuid(charUuid);
      const svc = servicesRef.current.find((s) => normalizeUuid(s.uuid) === normSvc);
      const ch = svc?.characteristics.find((c) => normalizeUuid(c.uuid) === normChar);
      if (!ch?.rawRef) {
        const error = `Characteristic ${charUuid} is not exposed by the connected peripheral.`;
        addLog('error', 'GATT Write Error', error);
        return { ok: false, error };
      }

      const hexStr = Array.from(payload)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();

      try {
        const ref = ch.rawRef;
        if (withResponse && typeof ref.writeValueWithResponse === 'function' && ch.properties.write) {
          await ref.writeValueWithResponse(payload);
        } else if (!withResponse && typeof ref.writeValueWithoutResponse === 'function' && ch.properties.writeWithoutResponse) {
          await ref.writeValueWithoutResponse(payload);
        } else if (typeof ref.writeValueWithResponse === 'function' && ch.properties.write) {
          await ref.writeValueWithResponse(payload);
        } else if (typeof ref.writeValueWithoutResponse === 'function' && ch.properties.writeWithoutResponse) {
          await ref.writeValueWithoutResponse(payload);
        } else {
          await ref.writeValue(payload);
        }

        addLog('write', `Wrote ${payload.byteLength} byte(s) to ${ch.label}`, `0x${hexStr}`);
        return { ok: true };
      } catch (err: any) {
        const msg = err?.message || 'Peripheral rejected the GATT write command.';
        addLog('error', `Write rejected on ${ch.label}`, msg);
        return { ok: false, error: msg };
      }
    },
    [addLog]
  );

  const toggleNotifications = useCallback(
    async (serviceUuid: string, charUuid: string): Promise<boolean> => {
      const normSvc = normalizeUuid(serviceUuid);
      const normChar = normalizeUuid(charUuid);
      const key = `${normSvc}::${normChar}`;
      const svc = servicesRef.current.find((s) => normalizeUuid(s.uuid) === normSvc);
      const ch = svc?.characteristics.find((c) => normalizeUuid(c.uuid) === normChar);
      if (!ch?.rawRef || !connectedDeviceId) return false;

      if (ch.isNotifying) {
        try {
          await ch.rawRef.stopNotifications();
        } catch {
          // Ignore
        }
        const entry = notifyHandlersRef.current.get(key);
        if (entry) {
          try {
            entry.charRef.removeEventListener('characteristicvaluechanged', entry.handler);
          } catch {
            // Ignore
          }
          notifyHandlersRef.current.delete(key);
        }
        setServices((prev) =>
          prev.map((s) =>
            normalizeUuid(s.uuid) !== normSvc
              ? s
              : {
                  ...s,
                  characteristics: s.characteristics.map((c) =>
                    normalizeUuid(c.uuid) !== normChar ? c : { ...c, isNotifying: false }
                  ),
                }
          )
        );
        addLog('notify', `Unsubscribed from ${ch.label}`);
        return false;
      }

      const ok = await attachNotificationListener(connectedDeviceId, normSvc, normChar, ch.rawRef);
      if (ok) {
        setServices((prev) =>
          prev.map((s) =>
            normalizeUuid(s.uuid) !== normSvc
              ? s
              : {
                  ...s,
                  characteristics: s.characteristics.map((c) =>
                    normalizeUuid(c.uuid) !== normChar ? c : { ...c, isNotifying: true }
                  ),
                }
          )
        );
        addLog('notify', `Subscribed to live notifications on ${ch.label}`);
      }
      return ok;
    },
    [addLog, attachNotificationListener, connectedDeviceId]
  );

  const clearLogs = useCallback(() => setActivityLogs([]), []);
  const clearError = useCallback(() => setErrorMessage(null), []);
  const dismissDisconnectToast = useCallback(() => {
    setDisconnectToast(null);
    setReconnectSuccess(false);
  }, []);

  const connectedDevice = connectedDeviceId
    ? discoveredDevices.find((d) => d.id === connectedDeviceId) || null
    : null;

  return (
    <BluetoothContext.Provider
      value={{
        env,
        discoveredDevices,
        connectedDevice,
        connectedDeviceId,
        services,
        activityLogs,
        isScanning,
        isLiveLeScanning,
        isConnecting,
        connectingDeviceId,
        isReconnecting,
        reconnectSuccess,
        isBackgroundSyncActive,
        disconnectToast,
        errorMessage,
        recheckBleEnvironment,
        scanForDevice,
        startLiveLeScan,
        stopLiveLeScan,
        enableBeacioBackgroundSync,
        refreshPairedDevices,
        connectDevice,
        disconnectDevice,
        reconnectDevice,
        startRssiWatch,
        stopRssiWatch,
        readCharacteristic,
        writeCharacteristic,
        toggleNotifications,
        clearLogs,
        clearError,
        dismissDisconnectToast,
      }}
    >
      {children}
    </BluetoothContext.Provider>
  );
};

export function useBluetooth(): BluetoothContextValue {
  const ctx = useContext(BluetoothContext);
  if (!ctx) {
    throw new Error('useBluetooth must be used within a BluetoothProvider');
  }
  return ctx;
}
