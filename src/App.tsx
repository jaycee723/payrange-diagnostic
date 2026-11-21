/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Header, AppTab } from './components/Header';
import { SimpleLaundryController } from './components/SimpleLaundryController';
import { DeviceScannerAndProfiler } from './components/DeviceScannerAndProfiler';
import { GattExplorer } from './components/GattExplorer';
import { LogTimelineViewer } from './components/LogTimelineViewer';
import { ArchitectureDiagram } from './components/ArchitectureDiagram';
import { SwiftCodeViewer } from './components/SwiftCodeViewer';
import { LiveBleWorkbench } from './components/LiveBleWorkbench';
import { ReferenceImagesViewer } from './components/ReferenceImagesViewer';
import { RoadmapChecklist } from './components/RoadmapChecklist';
import { BLUKEY_GATT_SERVICES, BLUKEY_METADATA } from './data/blukeyGattDatabase';
import { CAPTURED_LOG_EVENTS } from './data/capturedLogs';
import { Download, Bluetooth, ExternalLink, ShieldCheck, Heart } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('simple');

  const exportFullDatabaseJson = () => {
    const exportData = {
      deviceMetadata: BLUKEY_METADATA,
      gattServices: BLUKEY_GATT_SERVICES,
      capturedLogEvents: CAPTURED_LOG_EVENTS,
      extractedAt: new Date().toISOString(),
      schemaVersion: '1.0.0',
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blukey_gatt_database_${BLUKEY_METADATA.systemId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* App Header & Navigation */}
      <Header activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === 'simple' && (
          <SimpleLaundryController
            onNavigateToProfiler={() => setActiveTab('scanner')}
          />
        )}
        {activeTab === 'scanner' && (
          <DeviceScannerAndProfiler
            onImportToActivation={(profile) => {
              setActiveTab('simple');
            }}
          />
        )}
        {activeTab === 'explorer' && <GattExplorer />}
        {activeTab === 'timeline' && <LogTimelineViewer />}
        {activeTab === 'architecture' && <ArchitectureDiagram />}
        {activeTab === 'swift' && <SwiftCodeViewer />}
        {activeTab === 'workbench' && <LiveBleWorkbench />}
        {activeTab === 'screenshots' && <ReferenceImagesViewer />}
        {activeTab === 'roadmap' && <RoadmapChecklist />}
      </main>

      {/* Global Quick Actions Bar */}
      <div className="border-t border-slate-900 bg-slate-950/90 py-4 px-4 sm:px-8 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Database Loaded: <strong>3 Services</strong>, <strong>10 Characteristics</strong>, <strong>22 Log Events</strong>, <strong>10 Evidence Screenshots</strong></span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={exportFullDatabaseJson}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-blue-400" />
              <span>Export Full JSON Database</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
