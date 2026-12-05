import React from 'react';
import { getRssiMetrics } from '../utils/rssiUtils';

export const SignalBars: React.FC<{ rssi: number | null; txPower?: number | null; compact?: boolean }> = ({
  rssi,
  txPower,
  compact = false,
}) => {
  const heights = compact ? ['h-1.5', 'h-2.5', 'h-3.5', 'h-4'] : ['h-2', 'h-3', 'h-4', 'h-5'];
  const widthClass = compact ? 'w-1' : 'w-1.5';

  if (rssi === null) {
    return (
      <div className="flex items-end gap-0.5" title="No live RSSI packet received yet">
        {[1, 2, 3, 4].map((level, idx) => (
          <span
            key={level}
            className={`${widthClass} rounded-sm bg-slate-700/70 ${heights[idx]}`}
          />
        ))}
      </div>
    );
  }

  const metrics = getRssiMetrics(rssi, txPower);
  return (
    <div
      className="flex items-end gap-0.5"
      title={`${metrics.rssi} dBm (${metrics.tier}, ${metrics.distanceLabel})`}
    >
      {[1, 2, 3, 4].map((level, idx) => (
        <span
          key={level}
          className={`${widthClass} rounded-sm transition-all duration-300 ${heights[idx]} ${
            level <= metrics.bars ? metrics.barColor : 'bg-slate-700/80'
          }`}
        />
      ))}
    </div>
  );
};

export const RssiSparkline: React.FC<{ history: number[]; txPower?: number | null }> = ({
  history,
  txPower,
}) => {
  if (history.length < 2) {
    return (
      <div className="h-12 w-full rounded-xl bg-slate-950/70 border border-slate-800/80 flex items-center justify-center text-[11px] text-slate-500">
        Waiting for live RSSI packets to plot trend...
      </div>
    );
  }

  const latest = history[history.length - 1];
  const metrics = getRssiMetrics(latest, txPower);
  const minRssi = -100;
  const maxRssi = -35;
  const width = 240;
  const height = 44;

  const points = history
    .map((val, idx) => {
      const x = (idx / Math.max(1, history.length - 1)) * width;
      const clamped = Math.max(minRssi, Math.min(maxRssi, val));
      const y = height - ((clamped - minRssi) / (maxRssi - minRssi)) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const lastPoint = points.split(' ').pop()?.split(',') || ['0', '22'];

  return (
    <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800/80">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-11 overflow-visible"
        preserveAspectRatio="none"
        aria-label="Live RSSI signal strength history"
      >
        {/* Reference threshold lines (-60 Optimal, -72 Good) */}
        <line
          x1="0"
          x2={width}
          y1={height - ((-60 - minRssi) / (maxRssi - minRssi)) * (height - 8) - 4}
          y2={height - ((-60 - minRssi) / (maxRssi - minRssi)) * (height - 8) - 4}
          className="stroke-emerald-500/25"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          points={points}
          className={metrics.strokeClass}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={lastPoint[0]}
          cy={lastPoint[1]}
          r="3.2"
          className="fill-white"
        />
      </svg>
    </div>
  );
};
