import React from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  Radio,
  Zap,
  Globe,
  BookOpen,
  Smartphone,
} from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';
import { getRssiMetrics } from '../utils/rssiUtils';
import { SignalBars } from './RssiSignalVisuals';

export type AppTab = 'machines' | 'inspector' | 'integration' | 'reference';

interface HeaderProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab }) => {
  const { env, connectedDevice } = useBluetooth();
  const rssiMetrics =
    connectedDevice && connectedDevice.rssi !== null
      ? getRssiMetrics(connectedDevice.rssi, connectedDevice.txPower)
      : null;

  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div
              className={`h-10 w-10 rounded-2xl flex items-center justify-center text-white shadow-lg flex-shrink-0 ${
                connectedDevice
                  ? 'bg-gradient-to-tr from-emerald-500 via-teal-500 to-cyan-500 shadow-emerald-500/25'
                  : 'bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 shadow-blue-500/25'
              }`}
            >
              {connectedDevice ? (
                <BluetoothConnected className="w-5 h-5" />
              ) : (
                <Bluetooth className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                  BluKey Laundry Controller
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  iOS &amp; Android BLE
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Simple Bluetooth Scanner • Live RSSI • GATT Control
              </p>
            </div>
          </div>

          {/* Compact Platform & Live Connection Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                env.isBeacio
                  ? 'bg-emerald-950/45 border-emerald-500/40 text-emerald-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              <Smartphone
                className={`w-3.5 h-3.5 ${env.isBeacio ? 'text-emerald-400' : 'text-cyan-400'}`}
              />
              <span className={env.isBeacio ? 'font-semibold' : ''}>{env.browserLabel}</span>
            </div>

            {connectedDevice ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-semibold truncate max-w-[160px]">{connectedDevice.name}</span>
                {rssiMetrics && (
                  <span className="flex items-center gap-1.5 pl-1 border-l border-emerald-500/30 font-mono text-[11px]">
                    <SignalBars rssi={connectedDevice.rssi} txPower={connectedDevice.txPower} compact />
                    {rssiMetrics.rssi} dBm
                  </span>
                )}
              </div>
            ) : (
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                  env.hasWebBluetooth
                    ? 'bg-slate-900 border-slate-800 text-slate-300'
                    : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
                }`}
              >
                <Radio
                  className={`w-3.5 h-3.5 ${
                    env.hasWebBluetooth ? 'text-blue-400' : 'text-amber-400'
                  }`}
                />
                <span>
                  {env.hasWebBluetooth
                    ? env.isBeacio
                      ? 'Beacio Ready'
                      : 'BLE Ready'
                    : env.isIOS
                    ? 'Enable Beacio in Safari'
                    : 'Use Beacio / Chrome'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Consolidated 4-Tab Primary Navigation */}
        <nav aria-label="Primary navigation" className="flex space-x-1.5 overflow-x-auto no-scrollbar border-t border-slate-900 pt-1.5 pb-2.5">
          {[
            { id: 'machines', label: 'Machines', icon: Zap, isHighlight: true },
            { id: 'inspector', label: 'BLE Inspector', icon: Bluetooth },
            { id: 'integration', label: 'Integration Hub', icon: Globe },
            { id: 'reference', label: 'Reference Library', icon: BookOpen },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as AppTab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  isActive
                    ? tab.isHighlight
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-500/25 ring-1 ring-white/20'
                      : 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                    : tab.isHighlight
                    ? 'bg-blue-950/40 text-blue-300 border border-blue-500/30 hover:bg-blue-900/50'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? 'text-white' : tab.isHighlight ? 'text-cyan-400' : 'text-slate-400'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
