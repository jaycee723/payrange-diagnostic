/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BluetoothProvider, useBluetooth } from './context/BluetoothContext';
import { Header, AppTab } from './components/Header';
import { UnifiedMachineDashboard } from './components/UnifiedMachineDashboard';
import { LiveBleWorkbench } from './components/LiveBleWorkbench';
import { IntegrationHub } from './components/IntegrationHub';
import { ReferenceLibrary } from './components/ReferenceLibrary';
import { BleConnectionToast } from './components/BleConnectionToast';
import { BLUKEY_GATT_SERVICES, BLUKEY_METADATA } from './data/blukeyGattDatabase';
import { CAPTURED_LOG_EVENTS } from './data/capturedLogs';
import { PAYRANGE_DOMAIN_SECURITY } from './data/payrangeDomainSecurity';
import { PAYRANGE_COMMERCIAL_SPECS } from './data/payrangeCommercialSpecs';
import { Download } from 'lucide-react';

const AppShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTab>('machines');
  const {
    disconnectToast,
    isReconnecting,
    reconnectSuccess,
    reconnectDevice,
    dismissDisconnectToast,
    connectedDevice,
  } = useBluetooth();

  const exportFullDatabaseJson = () => {
    const exportData = {
      deviceMetadata: BLUKEY_METADATA,
      domainSecurity: PAYRANGE_DOMAIN_SECURITY,
      commercialSpecs: PAYRANGE_COMMERCIAL_SPECS,
      gattServices: BLUKEY_GATT_SERVICES,
      capturedLogEvents: CAPTURED_LOG_EVENTS,
      extractedAt: new Date().toISOString(),
      schemaVersion: '1.2.0',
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
      {/* Global Real BLE Disconnection Alert & Instant Reconnect Toast */}
      <BleConnectionToast
        disconnectInfo={disconnectToast}
        isReconnecting={isReconnecting}
        reconnectSuccess={reconnectSuccess}
        onReconnect={() => {
          reconnectDevice();
        }}
        onDismiss={dismissDisconnectToast}
      />

      {/* Consolidated 4-Tab Header */}
      <Header activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'machines' && (
          <UnifiedMachineDashboard
            onOpenIntegrationTab={() => setActiveTab('integration')}
          />
        )}
        {activeTab === 'inspector' && (
          <LiveBleWorkbench onOpenSwiftTab={() => setActiveTab('integration')} />
        )}
        {activeTab === 'integration' && <IntegrationHub />}
        {activeTab === 'reference' && <ReferenceLibrary />}
      </main>

      {/* Compact Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/90 py-3.5 px-4 sm:px-8 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connectedDevice ? 'bg-emerald-500 animate-pulse' : 'bg-blue-500'
              }`}
            />
            <span>
              {connectedDevice ? (
                <>
                  Live BLE Connected: <strong className="text-emerald-300">{connectedDevice.name}</strong>
                </>
              ) : (
                'Real Web Bluetooth & Beacio Safari Engine Ready'
              )}
            </span>
          </div>

          <button
            onClick={exportFullDatabaseJson}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-blue-400" />
            <span>Export Reference JSON</span>
          </button>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <BluetoothProvider>
      <AppShell />
    </BluetoothProvider>
  );
}
