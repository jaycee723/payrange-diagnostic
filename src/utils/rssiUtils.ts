/**
 * Real-time BLE RSSI signal strength & proximity utilities.
 */

export interface RssiMetrics {
  rssi: number;
  percent: number;
  bars: 1 | 2 | 3 | 4;
  tier: 'Optimal' | 'Good' | 'Fair' | 'Weak';
  distanceFeet: number;
  distanceLabel: string;
  guidance: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  barColor: string;
  strokeClass: string;
}

/**
 * Converts a real BLE RSSI value (in dBm) into human-readable proximity metrics.
 * Uses log-distance path loss with advertised txPower when present (fallback -55 dBm).
 */
export function getRssiMetrics(rssi: number, txPower?: number | null): RssiMetrics {
  const clamped = Math.max(-100, Math.min(-35, Math.round(rssi)));
  const percent = Math.max(0, Math.min(100, Math.round(((clamped + 100) / 65) * 100)));

  // Reference RSSI at 1 meter: use real txPower if valid, else standard BLE -55 dBm
  const refPower = typeof txPower === 'number' && txPower <= -20 && txPower >= -90 ? txPower : -55;
  const pathLossExponent = 2.4; // typical indoor laundry room environment
  const meters = Math.pow(10, (refPower - clamped) / (10 * pathLossExponent));
  const feet = Math.max(0.5, Math.min(45, Math.round(meters * 3.28084 * 2) / 2));
  const distanceLabel = `~${feet.toFixed(1)} ft`;

  if (clamped >= -60) {
    return {
      rssi: clamped,
      percent,
      bars: 4,
      tier: 'Optimal',
      distanceFeet: feet,
      distanceLabel,
      guidance: 'Optimal range — right next to the machine for a fast, reliable BLE link.',
      textColor: 'text-emerald-400',
      bgColor: 'bg-emerald-500/15',
      borderColor: 'border-emerald-500/40',
      barColor: 'bg-emerald-400',
      strokeClass: 'stroke-emerald-400',
    };
  }

  if (clamped >= -72) {
    return {
      rssi: clamped,
      percent,
      bars: 3,
      tier: 'Good',
      distanceFeet: feet,
      distanceLabel,
      guidance: 'Good proximity — ready to connect and profile.',
      textColor: 'text-cyan-400',
      bgColor: 'bg-cyan-500/15',
      borderColor: 'border-cyan-500/40',
      barColor: 'bg-cyan-400',
      strokeClass: 'stroke-cyan-400',
    };
  }

  if (clamped >= -82) {
    return {
      rssi: clamped,
      percent,
      bars: 2,
      tier: 'Fair',
      distanceFeet: feet,
      distanceLabel,
      guidance: 'Move 2–3 steps closer for a faster, more stable handshake.',
      textColor: 'text-amber-400',
      bgColor: 'bg-amber-500/15',
      borderColor: 'border-amber-500/40',
      barColor: 'bg-amber-400',
      strokeClass: 'stroke-amber-400',
    };
  }

  return {
    rssi: clamped,
    percent,
    bars: 1,
    tier: 'Weak',
    distanceFeet: feet,
    distanceLabel,
    guidance: 'Signal is weak — walk closer to the machine to avoid connection drops.',
    textColor: 'text-rose-400',
    bgColor: 'bg-rose-500/15',
    borderColor: 'border-rose-500/40',
    barColor: 'bg-rose-400',
    strokeClass: 'stroke-rose-400',
  };
}
