import { BLUKEY_METADATA } from '../data/blukeyGattDatabase';

export interface MachineCycleSetting {
  opcode: string;
  name: string;
  inventoryItem: string; // Strictly follows capitalization rule e.g. 11oz, 1 L
  defaultDurationMinutes: number;
  waterOrHeat: string;
  description: string;
}

export interface SavedMachineProfile {
  id: string;
  customName: string;
  applianceType: 'washer' | 'dryer';
  localName: string;
  macAddress: string;
  systemId: string;
  firmwareRev: string;
  softwareRev: string;
  manufacturer: string;
  rssi: number;
  advertisedServiceUuid: string;
  capabilityHex: string;
  supportedCycles: MachineCycleSetting[];
  watchdogLimitSeconds: number;
  lastConnectedAt: string;
  isDefault?: boolean;
}

export const DEFAULT_PROFILES: SavedMachineProfile[] = [
  {
    id: 'blukey-washer-primary',
    customName: 'Main Laundry Room — Washer #1',
    applianceType: 'washer',
    localName: 'PayRange',
    macAddress: '48:3B:00:E8:79:7C',
    systemId: '483B00FEFFE8797C',
    firmwareRev: '5',
    softwareRev: 'Jul 26 2017',
    manufacturer: 'PayRange',
    rssi: -72,
    advertisedServiceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    capabilityHex: '01000218001A001C001D001F0021002200',
    watchdogLimitSeconds: 10.56,
    lastConnectedAt: '2026-11-16 09:12 AM',
    isDefault: true,
    supportedCycles: [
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
        description: 'Thick blankets, denim, and heavy towels.',
      },
      {
        opcode: '0x0218',
        name: 'Quick Express Wash',
        inventoryItem: '8oz Light Detergent Load',
        defaultDurationMinutes: 18,
        waterOrHeat: 'Warm Fast Wash',
        description: 'Speed wash for lightly soiled items in under 20 mins.',
      },
      {
        opcode: '0x0022',
        name: 'Sanitize Extra Rinse',
        inventoryItem: '1 L Fresh Water Flush',
        defaultDurationMinutes: 14,
        waterOrHeat: 'Cold Fresh Rinse',
        description: 'Secondary rinse to thoroughly purge detergent residue.',
      },
    ],
  },
  {
    id: 'blukey-dryer-primary',
    customName: 'Main Laundry Room — Dryer #2',
    applianceType: 'dryer',
    localName: 'PayRange-Dryer',
    macAddress: '48:3B:00:E8:80:1A',
    systemId: '483B00FEFFE8801A',
    firmwareRev: '5',
    softwareRev: 'Jul 26 2017',
    manufacturer: 'PayRange',
    rssi: -68,
    advertisedServiceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    capabilityHex: '01010218001A001D002100',
    watchdogLimitSeconds: 10.56,
    lastConnectedAt: '2026-11-16 08:45 AM',
    supportedCycles: [
      {
        opcode: '0x0218',
        name: 'Standard Cotton Dry',
        inventoryItem: '11oz Anti-Static Softener',
        defaultDurationMinutes: 45,
        waterOrHeat: 'High Heat Tumble',
        description: 'Everyday cottons, sheets, and mixed clothes.',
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
        description: 'Thick bath towels, heavy fleece, and bedding.',
      },
      {
        opcode: '0x0218',
        name: 'Touch-Up Express Dry',
        inventoryItem: '8oz Rapid Fluff',
        defaultDurationMinutes: 20,
        waterOrHeat: 'Medium Heat Fluff',
        description: 'Rapid wrinkle release and touch-up cycle.',
      },
    ],
  },
];

const STORAGE_KEY_PROFILES = 'blukey_saved_machine_profiles_v1';
const STORAGE_KEY_ACTIVE = 'blukey_active_machine_profile_id_v1';

export const ProfileStorage = {
  getProfiles(): SavedMachineProfile[] {
    if (typeof window === 'undefined') return DEFAULT_PROFILES;
    try {
      const data = localStorage.getItem(STORAGE_KEY_PROFILES);
      if (!data) {
        localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(DEFAULT_PROFILES));
        return DEFAULT_PROFILES;
      }
      return JSON.parse(data);
    } catch {
      return DEFAULT_PROFILES;
    }
  },

  saveProfile(profile: SavedMachineProfile): SavedMachineProfile[] {
    const list = this.getProfiles();
    const existingIndex = list.findIndex((p) => p.id === profile.id);
    let updated: SavedMachineProfile[];
    if (existingIndex >= 0) {
      updated = [...list];
      updated[existingIndex] = profile;
    } else {
      updated = [profile, ...list];
    }
    try {
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed saving profiles to localStorage', e);
    }
    return updated;
  },

  deleteProfile(id: string): SavedMachineProfile[] {
    const list = this.getProfiles();
    const updated = list.filter((p) => p.id !== id);
    try {
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed deleting profile', e);
    }
    return updated;
  },

  getActiveProfileId(): string {
    if (typeof window === 'undefined') return DEFAULT_PROFILES[0].id;
    try {
      return localStorage.getItem(STORAGE_KEY_ACTIVE) || DEFAULT_PROFILES[0].id;
    } catch {
      return DEFAULT_PROFILES[0].id;
    }
  },

  setActiveProfileId(id: string) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE, id);
    } catch {}
  },

  getActiveProfile(): SavedMachineProfile {
    const list = this.getProfiles();
    const activeId = this.getActiveProfileId();
    return list.find((p) => p.id === activeId) || list[0] || DEFAULT_PROFILES[0];
  },
};
