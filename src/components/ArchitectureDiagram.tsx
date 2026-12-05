import React, { useState } from 'react';
import {
  Smartphone,
  Radio,
  Cpu,
  ShieldCheck,
  Server,
  ArrowRight,
  Lock,
  AlertTriangle,
  Layers,
  Zap,
  Globe,
  Copy,
  Check,
} from 'lucide-react';
import {
  PAYRANGE_DOMAIN_SECURITY,
  PAYRANGE_DOMAIN_SECURITY_YAML,
} from '../data/payrangeDomainSecurity';

export const ArchitectureDiagram: React.FC = () => {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [artifactFormat, setArtifactFormat] = useState<'yaml' | 'json'>('yaml');
  const [copiedArtifact, setCopiedArtifact] = useState<boolean>(false);

  const primaryHost = PAYRANGE_DOMAIN_SECURITY.hosts[0];
  const primaryDomain = PAYRANGE_DOMAIN_SECURITY.domains[0];

  const handleCopyArtifact = async () => {
    const content =
      artifactFormat === 'yaml'
        ? PAYRANGE_DOMAIN_SECURITY_YAML
        : JSON.stringify(PAYRANGE_DOMAIN_SECURITY, null, 2);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedArtifact(true);
      setTimeout(() => setCopiedArtifact(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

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
      title: '4. REST Cloud Authorization & HMAC-SHA256 TLV Signing',
      actor: 'Authorized Operator Backend',
      target: 'https://api.payrange.com',
      color: 'indigo',
      summary: 'Submits (Serial/System ID + Fresh Session Nonce + Cycle) via REST JSON over HTTPS TLSv1.3',
      details:
        'Using an Operator Portal API Key or Bearer Token, the backend calls PayRange REST endpoints (e.g., /operator/v1/sessions or /kiosk/v1/nonce) to mint a single-use Proprietary TLV vend ticket signed with HMAC-SHA256.',
      codeSnippet: `POST https://api.payrange.com/operator/v1/sessions { machine_id, session_nonce, cycle_id }`,
    },
    {
      id: 5,
      title: '5. TLV Vend Ticket Write (BF03260C)',
      actor: 'Mobile Client',
      target: 'BluKey Controller',
      color: 'emerald',
      summary: 'Writes HMAC-SHA256 signed Proprietary TLV frame to BF03260C within the 10.56s watchdog window',
      details:
        'The BluKey SoC verifies the HMAC-SHA256 signature over the Proprietary TLV payload against the active session nonce (AES-CMAC is reserved for internal firmware updates). BF03260C is writable for tickets and readable for session status.',
      codeSnippet: `peripheral.writeValue(signedTlvTicket, for: bf03260cChar, type: .withResponse)`,
    },
    {
      id: 6,
      title: '6. BluKey Pulse Relay or MDB Level 2/3 Trigger',
      actor: 'BluKey Hardware',
      target: 'Laundry / Vending Board',
      color: 'purple',
      summary: 'BluKey Pulse closes dry-contact coin relay (laundry); BluKey Plus issues MDB Level 2/3 serial vend',
      details:
        'Commercial laundry machines (e.g., Speed Queen) use BluKey Pulse dry-contact relays to simulate coin pulses, while vending machines use BluKey Plus / Select over NAMA/ICP MDB Level 2/3. Status A87988B9 transitions to active.',
      codeSnippet: `BluKey Pulse -> Dry-Contact Coin Pulse | BluKey Plus -> MDB Level 2/3 Serial`,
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
              <span className="text-[10px] text-emerald-400 font-mono">
                HTTPS {primaryHost.tls_version} · HSTS
              </span>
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
              Authorized PayRange &amp; BluKey Pathways
            </div>
            <p className="leading-relaxed">
              To run a legitimate, software-defined PayRange BluKey integration without extra hardware:
            </p>
            <ul className="space-y-1 list-disc list-inside text-slate-200">
              <li><strong>PayRange Operator / Partner API:</strong> Authorized operators and partners obtain HTTPS TLSv1.3 credentials to exchange fresh BluKey session nonces (<code className="text-cyan-300 font-mono">18CDA784</code>) for signed vend tickets.</li>
              <li><strong>PayRange MANAGE Portal:</strong> Register BluKey serial numbers, assign machine pricing, and verify active hardware status directly at <code className="text-cyan-300 font-mono">manage.payrange.com</code>.</li>
              <li><strong>BluKey Telemetry &amp; Support Registry:</strong> Capture GATT Device Info (<code className="text-cyan-300 font-mono">2A23</code>/<code className="text-cyan-300 font-mono">2A25</code>/<code className="text-cyan-300 font-mono">2A26</code>) and Capability Maps (<code className="text-cyan-300 font-mono">99564A02</code>) to streamline PayRange Partner Support onboarding.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Probed Domain & Transport Security Posture (payrange.com) */}
      <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Domain &amp; Transport Security Posture ({primaryHost.host})
              </h3>
              <p className="text-xs text-slate-400">
                Probed {PAYRANGE_DOMAIN_SECURITY.generated} • Source: {PAYRANGE_DOMAIN_SECURITY.source}
              </p>
            </div>
          </div>

          <span className="self-start sm:self-center text-[11px] font-mono px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
            {primaryHost.tls_version} · HSTS {Math.round(primaryHost.hsts_max_age / 86400)}d
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Transport & Host Security */}
          <div className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2.5">
            <h4 className="text-sm font-bold text-white flex items-center justify-between">
              <span>Transport &amp; Host Security</span>
              <code className="text-cyan-300 font-mono text-xs">{primaryHost.host}</code>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">HTTPS</span>
                <span className="font-semibold text-emerald-400">{primaryHost.https ? 'Enabled (Required)' : 'Disabled'}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">TLS Version</span>
                <span className="font-mono font-semibold text-cyan-300">{primaryHost.tls_version}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">HSTS Policy</span>
                <span className="font-mono text-emerald-300">
                  {primaryHost.hsts ? `max-age=${primaryHost.hsts_max_age}` : 'Absent'}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">Cert Expires</span>
                <span className="font-mono text-slate-200 text-[11px]">{primaryHost.cert_expires}</span>
              </div>
            </div>
          </div>

          {/* Domain DNS / Email Controls */}
          <div className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2.5">
            <h4 className="text-sm font-bold text-white flex items-center justify-between">
              <span>Domain (DNS / Email) Controls</span>
              <code className="text-cyan-300 font-mono text-xs">{primaryDomain.domain}</code>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">DNSSEC</span>
                <span className={primaryDomain.dnssec ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                  {primaryDomain.dnssec ? 'Enabled' : 'Absent (false)'}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">CAA Records</span>
                <span className="font-mono text-slate-300">
                  {primaryDomain.caa.length > 0 ? primaryDomain.caa.join(', ') : 'None ([])'}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">SPF</span>
                <span className={primaryDomain.spf ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                  {primaryDomain.spf ? 'Present (true)' : 'Absent'}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase block">DMARC</span>
                <span className="font-mono text-amber-300">
                  {primaryDomain.dmarc ? `Present (p=${primaryDomain.dmarc_policy})` : 'Absent'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Raw Artifact Viewer (YAML / JSON) */}
        <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
          <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-slate-300">payrange-domain-security.{artifactFormat}</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setArtifactFormat('yaml')}
                className={`px-2 py-1 rounded text-[11px] font-semibold ${
                  artifactFormat === 'yaml'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                YAML
              </button>
              <button
                onClick={() => setArtifactFormat('json')}
                className={`px-2 py-1 rounded text-[11px] font-semibold ${
                  artifactFormat === 'json'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                JSON
              </button>
              <button
                onClick={handleCopyArtifact}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1"
              >
                {copiedArtifact ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-cyan-400" />
                )}
                <span>{copiedArtifact ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
          <pre className="p-3.5 text-[11px] font-mono text-cyan-200/90 overflow-x-auto leading-relaxed">
            {artifactFormat === 'yaml'
              ? PAYRANGE_DOMAIN_SECURITY_YAML
              : JSON.stringify(PAYRANGE_DOMAIN_SECURITY, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
};
