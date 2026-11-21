import React from 'react';
import { Bluetooth, Radio, ShieldAlert, Cpu, Layers, Zap, Terminal } from 'lucide-react';
import { BLUKEY_METADATA } from '../data/blukeyGattDatabase';

export type AppTab = 'simple' | 'scanner' | 'explorer' | 'timeline' | 'architecture' | 'swift' | 'workbench' | 'screenshots' | 'roadmap';

interface HeaderProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab }) => {
  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-2xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25">
              <Bluetooth className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-white">
                  BluKey Laundry Controller
                </h1>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-md bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  Easy iOS / BLE
                </span>
              </div>
              <p className="text-xs text-slate-400">
                1-Touch Washer &amp; Dryer Activation • Verified Handshake Pipeline
              </p>
            </div>
          </div>

          {/* Quick Hardware Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              <span>MAC: <code className="text-cyan-300 font-mono">{BLUKEY_METADATA.macAddress}</code></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-indigo-400" />
              <span>SoC: <span className="text-slate-200">BlueRadios 0x0085</span></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/40 border border-emerald-800/50 text-emerald-300">
              <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />
              <span>Watchdog Guard: <span className="font-semibold">{BLUKEY_METADATA.connectionWatchdogLimitSec}s</span></span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-1.5 overflow-x-auto no-scrollbar border-t border-slate-900 pt-1.5 pb-2.5">
          {[
            { id: 'simple', label: '🧺 Quick Start Machine', icon: Zap, isHighlight: true },
            { id: 'scanner', label: '🔍 Device Scanner & Profiles', icon: Radio },
            { id: 'explorer', label: 'GATT Database', icon: Layers },
            { id: 'timeline', label: 'Captured Log Trace', icon: Radio },
            { id: 'architecture', label: 'System & Security Map', icon: Cpu },
            { id: 'swift', label: 'iOS Swift Code', icon: Terminal },
            { id: 'workbench', label: 'Live BLE / Simulator', icon: Radio },
            { id: 'screenshots', label: 'Captured Evidence (10)', icon: Layers },
            { id: 'roadmap', label: 'Integration Roadmap', icon: ShieldAlert },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as AppTab)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  isActive
                    ? tab.isHighlight 
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-500/25 ring-1 ring-white/20'
                      : 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                    : tab.isHighlight
                    ? 'bg-blue-950/40 text-blue-300 border border-blue-500/30 hover:bg-blue-900/50'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : tab.isHighlight ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
