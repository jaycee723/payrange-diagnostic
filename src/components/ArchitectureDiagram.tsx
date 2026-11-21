import React, { useState } from 'react';
import { Smartphone, Radio, Cpu, ShieldCheck, Server, ArrowRight, Lock, Key, AlertTriangle, Layers, Zap } from 'lucide-react';

export const ArchitectureDiagram: React.FC = () => {
  const [activeStep, setActiveStep] = useState<number>(1);

  const steps = [
    {
      id: 1,
      title: '1. BLE Discovery & Adv Packet Inspection',
      actor: 'iOS App (CoreBluetooth)',
      target: 'BluKey Peripheral',
      color: 'blue',
      summary: 'App scans for Primary Service DA2B84F1-6279-48DE-BDC0-AFBEA0226079 or Manufacturer 0x0085',
      details:
        'The BluKey advertises its presence with 15 bytes of manufacturer data (0x8500ff...). The iOS app filters for this payload to locate nearby washers and dryers without needing pairing dialogs.',
      codeSnippet: `centralManager.scanForPeripherals(withServices: [BluKeyConstants.applicationServiceUUID])`,
    },
    {
      id: 2,
      title: '2. Connection & Capability Discovery',
      actor: 'iOS App',
      target: 'GATT Database',
      color: 'cyan',
      summary: 'App resolves the 3 services, reads 17-byte capability vector (99564A02) and System MAC (2A23)',
      details:
        'The mobile client discovers the cycle list (0x0218, 0x001A...) and validates the machine status register A87988B9 == 0x01 (Ready). Crucially, the 10-second watchdog timer starts immediately upon connection.',
      codeSnippet: `peripheral.readValue(for: capabilityMapChar) // 01000218001A001C...`,
    },
    {
      id: 3,
      title: '3. Challenge Nonce Retrieval (Anti-Replay)',
      actor: 'BluKey Hardware',
      target: 'iOS App',
      color: 'amber',
      summary: 'BluKey provides a 20-byte pseudo-random cryptographic nonce via Characteristic 18CDA784',
      details:
        'To prevent replay attacks, the BluKey microcontroller yields an ephemeral session nonce. This nonce must be bound to the upcoming cloud payment verification.',
      codeSnippet: `peripheral.readValue(for: sessionNonceChar) // Returns 20 dynamic challenge bytes`,
    },
    {
      id: 4,
      title: '4. Cloud Authorization & Vend Ticket Signing',
      actor: 'iOS App',
      target: 'PayRange Cloud API',
      color: 'indigo',
      summary: 'Client submits (User Token + Machine System ID + Session Nonce + Selected Cycle) over HTTPS',
      details:
        'The PayRange cloud verifies user balance, machine ownership, and mints an ephemeral HMAC-SHA256/AES signed ticket keyed with the BluKey hardware master secret.',
      codeSnippet: `POST /api/v1/machines/vend/sign { machine_id, session_nonce, cycle_id }`,
    },
    {
      id: 5,
      title: '5. Machine Activation Write (BF03260C)',
      actor: 'iOS App',
      target: 'BluKey Controller',
      color: 'emerald',
      summary: 'iOS writes the signed vend token to Characteristic BF03260C within the 10-second window',
      details:
        'The BluKey SoC validates the signature locally against the current session nonce. If authentic, it accepts the ticket and triggers Characteristic FDD6B4D3 (Interlock Acknowledgment).',
      codeSnippet: `peripheral.writeValue(signedTicket, for: commandActivationChar, type: .withResponse)`,
    },
    {
      id: 6,
      title: '6. Appliance Relay / MDB Pulse Trigger',
      actor: 'BluKey Optocoupler',
      target: 'Washer / Dryer Mainboard',
      color: 'purple',
      summary: 'Hardware closes optocoupler relay, pulsing coin-drop line or MDB command to start motor',
      details:
        'The physical machine detects coin credit / cycle activation. Water valves open or heating coils engage, and the status register flips to 0x00 (Machine In-Use) until cycle end.',
      codeSnippet: `Physical optocoupler closure -> Multi-Drop Bus (MDB) Cycle Start`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Overview */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 shadow-xl">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold mb-2">
            <Layers className="w-3.5 h-3.5" />
            End-to-End System &amp; Protocol Architecture
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            BluKey Physical &amp; Cryptographic Architecture Map
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Understanding the multi-tier pathway between the iOS CoreBluetooth application, the embedded 
            BlueRadios BLE SoC, the cloud authentication infrastructure, and the physical commercial laundry controller.
          </p>
        </div>
      </div>

      {/* Visual System Components Box */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Component 1: iOS Mobile */}
        <div className="p-4 rounded-xl bg-slate-900/80 border border-blue-500/30 relative overflow-hidden">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">iOS Application</h4>
              <span className="text-[10px] text-blue-400 font-mono">CoreBluetooth / SwiftUI</span>
            </div>
          </div>
          <ul className="text-xs text-slate-300 space-y-1 mt-2">
            <li>• Scans Service <code className="text-cyan-300">DA2B84F1</code></li>
            <li>• Reads Capability Map &amp; MAC</li>
            <li>• Submits Nonce to Cloud API</li>
            <li>• Writes Signed Vend Ticket</li>
          </ul>
        </div>

        {/* Component 2: BluKey BLE SoC */}
        <div className="p-4 rounded-xl bg-slate-900/80 border border-cyan-500/30 relative overflow-hidden">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">BluKey Hardware</h4>
              <span className="text-[10px] text-cyan-400 font-mono">BlueRadios nBlue SoC</span>
            </div>
          </div>
          <ul className="text-xs text-slate-300 space-y-1 mt-2">
            <li>• Advertises PayRange beacons</li>
            <li>• 10.56s Watchdog timer guard</li>
            <li>• Generates 20-byte session nonce</li>
            <li>• Verifies cryptographic tickets</li>
          </ul>
        </div>

        {/* Component 3: Appliance Controller */}
        <div className="p-4 rounded-xl bg-slate-900/80 border border-purple-500/30 relative overflow-hidden">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-lg bg-purple-500/20 text-purple-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Laundry Controller</h4>
              <span className="text-[10px] text-purple-400 font-mono">Washer / Dryer Board</span>
            </div>
          </div>
          <ul className="text-xs text-slate-300 space-y-1 mt-2">
            <li>• MDB / Pulse optocoupler harness</li>
            <li>• Reads coin-drop simulation line</li>
            <li>• Unlocks water valves / heater</li>
            <li>• Interlock line monitored by BluKey</li>
          </ul>
        </div>

        {/* Component 4: Cloud Verification Server */}
        <div className="p-4 rounded-xl bg-slate-900/80 border border-emerald-500/30 relative overflow-hidden">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">PayRange Cloud API</h4>
              <span className="text-[10px] text-emerald-400 font-mono">HTTPS TLS Endpoint</span>
            </div>
          </div>
          <ul className="text-xs text-slate-300 space-y-1 mt-2">
            <li>• Validates user account &amp; wallet</li>
            <li>• Holds machine master secret keys</li>
            <li>• Signs single-use vend payload</li>
            <li>• Reconciles laundry operator revenue</li>
          </ul>
        </div>
      </div>

      {/* Interactive Step-by-Step Flow */}
      <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            Interactive Handshake Sequence
          </h3>
          <span className="text-xs text-slate-400">
            Click any step to inspect the protocol transaction and Swift implementation
          </span>
        </div>

        {/* Step Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {steps.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveStep(s.id)}
              className={`p-2.5 rounded-xl text-left border transition-all ${
                activeStep === s.id
                  ? 'bg-blue-600 text-white border-blue-400 shadow-md shadow-blue-500/20 font-semibold'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60'
              }`}
            >
              <span className="text-[10px] opacity-75 block font-mono">Step {s.id}</span>
              <span className="text-xs line-clamp-1">{s.title.split('. ')[1]}</span>
            </button>
          ))}
        </div>

        {/* Active Step Details */}
        {(() => {
          const current = steps.find((s) => s.id === activeStep)!;
          return (
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    Step {current.id} of 6
                  </span>
                  <h4 className="text-base font-bold text-white">{current.title}</h4>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                  <span className="text-cyan-300">{current.actor}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-emerald-300">{current.target}</span>
                </div>
              </div>

              <p className="text-sm text-slate-200">{current.details}</p>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Code / Protocol Operation
                </span>
                <code className="text-xs font-mono text-cyan-300 break-all select-all">
                  {current.codeSnippet}
                </code>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Security Analysis: Why Replay Attacks Fail & What Legitimate Integration Requires */}
      <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-rose-500/20 text-rose-400">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Protocol Security Analysis &amp; Anti-Replay Architecture
            </h3>
            <p className="text-xs text-slate-400">
              Why simple byte sniffing/mimicry fails, and the authorized paths for mobile integration
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
          <div className="p-4 rounded-xl bg-slate-900/70 border border-rose-900/40 space-y-2">
            <div className="flex items-center gap-1.5 text-rose-300 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              Why Packet Replay / Mimicry Fails
            </div>
            <p className="leading-relaxed">
              Commercial laundry systems like PayRange BluKey use <strong>cryptographic challenge-response mutual authentication</strong>. 
              The register <code className="text-cyan-300 font-mono">18CDA784-4BD3-4370-85BB-BFED91EC86AF</code> generates an ephemeral 
              single-use nonce on every connection session. 
            </p>
            <p className="leading-relaxed">
              If an attacker attempts to replay a previously captured command packet to <code className="text-cyan-300 font-mono">BF03260C</code>, 
              the microcontroller hashes the packet against the <em>current</em> session nonce. Because the nonces do not match, the command is 
              instantaneously discarded and the 10-second watchdog disconnects the link.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-emerald-900/40 space-y-2">
            <div className="flex items-center gap-1.5 text-emerald-300 font-semibold text-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Authorized Integration Pathways
            </div>
            <p className="leading-relaxed">
              To build a legitimate, working iOS client for laundry machines:
            </p>
            <ul className="space-y-1 list-disc list-inside text-slate-200">
              <li><strong>PayRange Operator / Partner API:</strong> Kiosk, property manager, or authorized operator accounts receive client credentials to request signed vend tokens through the REST API.</li>
              <li><strong>Custom Testbench Firmware:</strong> For proprietary/private laundry facilities or laboratory test equipment, the BlueRadios nBlue SoC can be loaded with custom firmware via Service <code className="text-cyan-300 font-mono">00001016</code> serial bridge.</li>
              <li><strong>Standard MDB Adapter:</strong> Adding an open MDB / pulse interface relay allows direct local Bluetooth control without cloud intermediaries.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
