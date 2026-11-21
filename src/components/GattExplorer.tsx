import React, { useState } from 'react';
import { Search, Copy, Check, ChevronDown, ChevronRight, ShieldCheck, Key, Terminal, Info } from 'lucide-react';
import { BLUKEY_GATT_SERVICES, BLUKEY_METADATA } from '../data/blukeyGattDatabase';
import { GattCharacteristicInfo } from '../types/blukey';

export const GattExplorer: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedService, setSelectedService] = useState<string>('all');
  const [expandedCharacteristics, setExpandedCharacteristics] = useState<Record<string, boolean>>({
    '99564A02-DC01-4D3C-B04E-3BB1EF0571B2': true,
    'BF03260C-7205-4C25-AF43-93B1C299D159': true,
    '18CDA784-4BD3-4370-85BB-BFED91EC86AF': true,
  });
  const [copiedUuid, setCopiedUuid] = useState<string | null>(null);

  const toggleExpand = (uuid: string) => {
    setExpandedCharacteristics((prev) => ({ ...prev, [uuid]: !prev[uuid] }));
  };

  const copyToClipboard = (text: string, uuid: string) => {
    navigator.clipboard.writeText(text);
    setCopiedUuid(uuid);
    setTimeout(() => setCopiedUuid(null), 2000);
  };

  const filteredServices = BLUKEY_GATT_SERVICES.filter((svc) => {
    if (selectedService !== 'all' && svc.type !== selectedService) return false;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const svcMatch = svc.name.toLowerCase().includes(term) || svc.uuid.toLowerCase().includes(term);
    const charMatch = svc.characteristics.some(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.uuid.toLowerCase().includes(term) ||
        c.parsedDescription.toLowerCase().includes(term) ||
        c.capturedValueHex.toLowerCase().includes(term)
    );
    return svcMatch || charMatch;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Context */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950/40 to-slate-900 border border-slate-800 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified BluKey BLE Hardware Extraction
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              GATT Service &amp; Characteristic Reference Database
            </h2>
            <p className="text-sm text-slate-300 max-w-3xl mt-1">
              Extracted from iOS nRF Connect connection logs &amp; GATT descriptors. Includes the 3 primary services, 
              10 characteristics, decoded capability maps, challenge registers, and machine control endpoints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
              <span className="text-slate-400 block">Identified Device</span>
              <span className="font-mono font-bold text-cyan-300">{BLUKEY_METADATA.localName}</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
              <span className="text-slate-400 block">Manufacturer Adv Payload</span>
              <span className="font-mono font-bold text-slate-200">{BLUKEY_METADATA.advertisementManufacturerHex.slice(0, 18)}...</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by UUID, register name, hex byte..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All Services (3)' },
            { id: 'Application', label: 'Application (6 Chars)' },
            { id: 'Device Information', label: 'Device Info 180A (4 Chars)' },
            { id: 'UART Modem / Hardware', label: 'BlueRadios Modem (4 Chars)' },
          ].map((filter) => (
            <button
              key={filter.id}
              onClick={() => setSelectedService(filter.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedService === filter.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {/* Services List */}
      <div className="space-y-6">
        {filteredServices.map((service) => (
          <div
            key={service.uuid}
            className="rounded-2xl border border-slate-800 bg-slate-950/70 overflow-hidden shadow-lg"
          >
            {/* Service Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-900/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${
                      service.type === 'Application'
                        ? 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                        : service.type === 'Device Information'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                    }`}
                  >
                    {service.type}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-white">{service.name}</h3>
                </div>
                <p className="text-xs text-slate-400 mt-1 max-w-3xl">{service.description}</p>
              </div>

              <div className="flex items-center gap-2">
                <code className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 text-cyan-300">
                  {service.uuid}
                </code>
                <button
                  onClick={() => copyToClipboard(service.uuid, service.uuid)}
                  title="Copy Service UUID"
                  className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-md transition-colors"
                >
                  {copiedUuid === service.uuid ? (
                    <Check className="w-4 h-4 text-green-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Characteristics Grid */}
            <div className="divide-y divide-slate-800/80">
              {service.characteristics
                .filter((c) => {
                  if (!searchTerm) return true;
                  const term = searchTerm.toLowerCase();
                  return (
                    c.name.toLowerCase().includes(term) ||
                    c.uuid.toLowerCase().includes(term) ||
                    c.parsedDescription.toLowerCase().includes(term) ||
                    c.capturedValueHex.toLowerCase().includes(term)
                  );
                })
                .map((char) => {
                  const isExpanded = !!expandedCharacteristics[char.uuid];
                  return (
                    <div key={char.uuid} className="p-4 sm:p-5 hover:bg-slate-900/30 transition-colors">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        {/* Title & UUID */}
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => toggleExpand(char.uuid)}
                              className="text-left font-semibold text-slate-100 hover:text-blue-400 text-sm sm:text-base flex items-center gap-1.5"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              )}
                              <span>{char.name}</span>
                            </button>
                            <span className="text-xs px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                              {char.shortName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 pl-6">
                            <span className="text-xs font-mono text-cyan-400 break-all">{char.uuid}</span>
                            <button
                              onClick={() => copyToClipboard(char.uuid, char.uuid)}
                              title="Copy UUID"
                              className="p-1 text-slate-500 hover:text-slate-300"
                            >
                              {copiedUuid === char.uuid ? (
                                <Check className="w-3.5 h-3.5 text-green-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Property Badges & Byte Size */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {char.properties.map((prop) => (
                            <span
                              key={prop}
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                                prop === 'Read'
                                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                                  : prop === 'Write'
                                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                  : prop === 'Notify'
                                  ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20'
                                  : 'bg-rose-500/10 text-rose-300 border-rose-500/20'
                              }`}
                            >
                              {prop}
                            </span>
                          ))}
                          <span className="text-[11px] font-mono text-slate-400 px-2 py-0.5 rounded bg-slate-900 border border-slate-800">
                            {char.byteLength} {char.byteLength === 1 ? 'byte' : 'bytes'}
                          </span>
                        </div>
                      </div>

                      {/* Summary Captured Value Box */}
                      <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3 pl-6">
                        <div className="md:col-span-5 p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                          <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider block mb-1">
                            Captured Hex Value (From Hardware)
                          </span>
                          <code className="text-xs font-mono text-amber-300 break-all select-all">
                            {char.capturedValueHex}
                          </code>
                        </div>

                        <div className="md:col-span-7 p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                          <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider block mb-1">
                            Parsed Protocol Semantics
                          </span>
                          <p className="text-xs text-slate-200">{char.parsedDescription}</p>
                        </div>
                      </div>

                      {/* Expanded In-Depth Details */}
                      {isExpanded && (
                        <div className="mt-4 pt-3 border-t border-slate-800/80 pl-6 space-y-3">
                          <div className="text-xs text-slate-300 space-y-2">
                            <div className="flex items-start gap-2">
                              <Info className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
                              <div>
                                <strong className="text-slate-200">Hardware &amp; Machine Role:</strong> {char.details}
                              </div>
                            </div>

                            {char.securityNotes && (
                              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-950/30 border border-rose-900/50 text-rose-300">
                                <Key className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                                <div>
                                  <strong className="text-rose-200">Cryptographic / Security Guard:</strong>{' '}
                                  {char.securityNotes}
                                </div>
                              </div>
                            )}

                            {char.writeLimit && (
                              <div className="text-[11px] text-slate-400 font-mono">
                                ATT MTU Limits: Write with response: {char.writeLimit.withResponse} bytes | Write without response: {char.writeLimit.withoutResponse} bytes
                              </div>
                            )}
                          </div>

                          {/* Swift CoreBluetooth Snippet */}
                          {char.exampleSwiftAccess && (
                            <div className="bg-slate-950 rounded-lg p-3 border border-slate-800">
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                                  <Terminal className="w-3.5 h-3.5 text-blue-400" />
                                  Swift CoreBluetooth Invocation
                                </span>
                                <button
                                  onClick={() => copyToClipboard(char.exampleSwiftAccess!, `swift-${char.uuid}`)}
                                  className="text-[11px] text-blue-400 hover:text-blue-300 flex items-center gap-1"
                                >
                                  {copiedUuid === `swift-${char.uuid}` ? (
                                    <>
                                      <Check className="w-3 h-3 text-green-400" /> Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" /> Copy
                                    </>
                                  )}
                                </button>
                              </div>
                              <pre className="text-xs font-mono text-emerald-400 overflow-x-auto whitespace-pre">
                                {char.exampleSwiftAccess}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
