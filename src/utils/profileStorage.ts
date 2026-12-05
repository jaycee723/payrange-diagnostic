import { BluKeyHardwareModelId } from '../data/payrangeCommercialSpecs';

export interface MachineCycleSetting {
  opcode: string;
  name: string;
  inventoryItem: string; // Capitalization rule e.g. 11oz, 1 L
  defaultDurationMinutes: number;
  waterOrHeat: string;
  description: string;
}

export interface SavedMachineProfile {
  id: string;
  bleDeviceId?: string;
  customName: string;
  applianceType: 'washer' | 'dryer' | 'unknown';
  hardwareModel?: BluKeyHardwareModelId;
  localName: string;
  macAddress: string;
  systemId: string;
  serialNumber?: string;
  modelNumber?: string;
  firmwareRev: string;
  softwareRev: string;
  manufacturer: string;
  rssi: number | null;
  advertisedServiceUuid: string;
  discoveredServiceUuids?: string[];
  capabilityHex: string;
  supportedCycles: MachineCycleSetting[];
  watchdogLimitSeconds: number;
  supportNotes?: string;
  lastConnectedAt: string;
}

const STORAGE_KEY_PROFILES = 'blukey_real_machine_profiles_v2';
const STORAGE_KEY_ACTIVE = 'blukey_real_active_profile_id_v2';

export const ProfileStorage = {
  getProfiles(): SavedMachineProfile[] {
    if (typeof window === 'undefined') return [];
    try {
      const data = localStorage.getItem(STORAGE_KEY_PROFILES);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveProfile(profile: SavedMachineProfile): SavedMachineProfile[] {
    const list = this.getProfiles();
    const existingIndex = list.findIndex(
      (p) => p.id === profile.id || (profile.bleDeviceId && p.bleDeviceId === profile.bleDeviceId)
    );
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

  getActiveProfileId(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(STORAGE_KEY_ACTIVE);
    } catch {
      return null;
    }
  },

  setActiveProfileId(id: string | null) {
    if (typeof window === 'undefined') return;
    try {
      if (id) {
        localStorage.setItem(STORAGE_KEY_ACTIVE, id);
      } else {
        localStorage.removeItem(STORAGE_KEY_ACTIVE);
      }
    } catch {
      // Ignore storage errors
    }
  },

  getActiveProfile(): SavedMachineProfile | null {
    const list = this.getProfiles();
    if (list.length === 0) return null;
    const activeId = this.getActiveProfileId();
    return list.find((p) => p.id === activeId) || list[0] || null;
  },
};
