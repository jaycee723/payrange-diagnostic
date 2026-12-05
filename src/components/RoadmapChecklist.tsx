import React, { useState } from 'react';
import { CheckSquare, Square, ShieldCheck, HelpCircle, HardDrive, Terminal, Cpu, CheckCircle2, ChevronRight, FileText } from 'lucide-react';

export const RoadmapChecklist: React.FC = () => {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({
    'c1': true,
    'c2': true,
    'c3': true,
    'c4': true,
    'c5': false,
    'c6': false,
    'c7': false,
  });

  const toggleCheck = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const checklistItems = [
    {
      id: 'c1',
      title: 'Analyze GATT Services & System Descriptors',
      status: 'Completed',
      description: 'Discovered Service DA2B84F1 (Application), 180A (Device Info), 00001016 (BlueRadios Modem). Parsed System ID 483B00FEFFE8797C into MAC 48:3B:00:E8:79:7C.',
    },
    {
      id: 'c2',
      title: 'Identify MTU Limits & Packet Lengths',
      status: 'Completed',
      description: 'Confirmed CoreBluetooth write limits: 20 bytes for write without response (default ATT MTU), up to 512 bytes with response.',
    },
    {
      id: 'c3',
      title: 'Identify 10.56s Watchdog Disconnect Guard',
      status: 'Completed',
      description: 'Analyzed connection timeout CBError [6] in connection logs. Established that unauthenticated BLE links are forcibly terminated after 10.5 seconds.',
    },
    {
      id: 'c4',
      title: 'Decode Capability Map & Cycle Vector (99564A02)',
      status: 'Completed',
      description: 'Parsed 17-byte capability register (01000218...) to extract supported washer/dryer opcodes (0x0218 Normal, 0x001A Delicate, etc.).',
    },
    {
      id: 'c5',
      title: 'Implement Swift CoreBluetooth Central Manager',
      status: 'Ready for Xcode',
      description: 'Integrate BluKeyBluetoothManager.swift and BluKeyConstants.swift into your iOS Xcode target with NSBluetoothAlwaysUsageDescription.',
    },
    {
      id: 'c6',
      title: 'Acquire Operator API Credentials / Vendor Token Access',
      status: 'Vendor Action Required',
      description: 'Contact PayRange Operator Support or register for the Partner / Enterprise API to obtain authorization keys for signing vend tokens.',
    },
    {
      id: 'c7',
      title: 'Bench Test Machine Activation on Isolated Hardware',
      status: 'Bench Test',
      description: 'Deploy to a physical iOS test device, pair with a testbench BluKey dongle or MDB simulator, and verify relay actuation.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-emerald-950/40 to-slate-900 border border-slate-800 shadow-xl">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Engineering Roadmap &amp; Vendor Integration
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Prototype Implementation Roadmap &amp; Checklist
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Step-by-step milestones to move from reverse-engineered GATT analysis to a production-ready iOS 
            application, including testbench hardware setup and required vendor cooperation.
          </p>
        </div>
      </div>

      {/* Development Checklist */}
      <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <CheckSquare className="w-4 h-4 text-emerald-400" />
          Technical Milestones Checklist
        </h3>

        <div className="space-y-2.5">
          {checklistItems.map((item) => {
            const isChecked = !!checkedItems[item.id];
            return (
              <div
                key={item.id}
                onClick={() => toggleCheck(item.id)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                  isChecked
                    ? 'bg-slate-900/40 border-slate-800 text-slate-300'
                    : 'bg-slate-900/80 border-slate-700/80 text-white hover:border-slate-600'
                }`}
              >
                <div className="mt-0.5 text-blue-400 flex-shrink-0">
                  {isChecked ? (
                    <CheckSquare className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-500" />
                  )}
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className={`font-semibold text-sm ${isChecked ? 'line-through text-slate-400' : 'text-white'}`}>
                      {item.title}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border self-start ${
                        item.status === 'Completed'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : item.status === 'Ready for Xcode'
                          ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Vendor Coordination & Inquiries Box */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left: Verified Commercial Protocol Specs */}
        <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">Verified Commercial Specs for PayRange</h4>
              <span className="text-xs text-slate-400">Resolved architecture + remaining portal credentials</span>
            </div>
          </div>

          <ul className="text-xs text-slate-300 space-y-2.5 mt-2">
            <li className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <strong className="text-white block mb-0.5">1. Operator API / Kiosk Token Endpoint (REST):</strong>
              JSON over HTTPS at <code className="text-cyan-300 font-mono">https://api.payrange.com</code> (paths like{' '}
              <code className="text-cyan-300 font-mono">/operator/v1/sessions</code> or{' '}
              <code className="text-cyan-300 font-mono">/kiosk/v1/nonce</code>). Request a fresh nonce per session and authenticate server-side with your PayRange Operator Portal API Key / Bearer Token.
            </li>
            <li className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <strong className="text-white block mb-0.5">2. BF03260C Token Format (TLV + HMAC-SHA256):</strong>
              Characteristic <code className="text-cyan-300 font-mono">BF03260C</code> (write ticket / read status) uses a{' '}
              <strong className="text-emerald-300">Proprietary TLV</strong> frame signed with{' '}
              <strong className="text-emerald-300">HMAC-SHA256</strong> (AES-CMAC is reserved for internal firmware updates).
            </li>
            <li className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <strong className="text-white block mb-0.5">3. BluKey Pulse (Laundry) vs. BluKey Plus (MDB):</strong>
              Commercial laundry machines (e.g., Speed Queen) use <strong className="text-cyan-300">BluKey Pulse</strong> dry-contact relay harnesses; vending machines use <strong className="text-indigo-300">BluKey Plus / Select</strong> on NAMA/ICP <strong className="text-indigo-300">MDB Level 2/3</strong>.
            </li>
          </ul>
        </div>

        {/* Right: Software-Defined BluKey Verification Setup */}
        <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">Software-Defined BluKey Verification</h4>
              <span className="text-xs text-slate-400">PayRange BluKey + mobile browser / iOS only</span>
            </div>
          </div>

          <ul className="text-xs text-slate-300 space-y-2.5 mt-2">
            <li className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <strong className="text-white block mb-0.5">1. BluKey Serial &amp; System ID Capture:</strong>
              Connect to each PayRange BluKey dongle in the Machines tab to record its Serial Number (2A25 / label), System ID (2A23), MAC address, and firmware version.
            </li>
            <li className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <strong className="text-white block mb-0.5">2. Live GATT &amp; RSSI Telemetry Inspection:</strong>
              Use the built-in BLE Inspector and Safari + Beacio (or Chrome) to verify service DA2B84F1, Capability Vector 99564A02, and Machine Status A87988B9 without extra sniffers.
            </li>
            <li className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <strong className="text-white block mb-0.5">3. PayRange MANAGE &amp; Partner Support Verification:</strong>
              Export your Gemini-prepared Support Dossier JSON/email to confirm device registration and authorized API credentials directly with PayRange.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
