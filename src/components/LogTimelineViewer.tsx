import React, { useState } from 'react';
import { Clock, AlertTriangle, ArrowRight, CheckCircle2, ShieldAlert, Filter, FileText, Search } from 'lucide-react';
import { CAPTURED_LOG_EVENTS } from '../data/capturedLogs';

export const LogTimelineViewer: React.FC = () => {
  const [filterType, setFilterType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredLogs = CAPTURED_LOG_EVENTS.filter((ev) => {
    if (filterType !== 'all' && ev.type !== filterType) return false;
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      ev.summary.toLowerCase().includes(query) ||
      (ev.rawBytesHex && ev.rawBytesHex.toLowerCase().includes(query)) ||
      (ev.targetUuid && ev.targetUuid.toLowerCase().includes(query)) ||
      (ev.notes && ev.notes.toLowerCase().includes(query))
    );
  });

  return (
    <div className="space-y-6">
      {/* Critical Insight Banner: 10.56s Watchdog */}
      <div className="p-5 rounded-2xl bg-amber-950/40 border border-amber-600/40 shadow-xl">
        <div className="flex items-start gap-4">
          <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 flex-shrink-0 mt-0.5">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-amber-200">
                Critical Hardware Behavior: 10.56-Second Watchdog Timeout
              </h3>
              <span className="px-2 py-0.5 rounded bg-amber-900/60 text-amber-300 text-xs font-mono font-semibold border border-amber-700/50">
                CBError [6] Timeout
              </span>
            </div>
            <p className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
              In both connection log trials (<code className="font-mono text-amber-300">connection_log_BluKey_2_50465ed3.txt</code>), 
              the BluKey device automatically drops the BLE connection at precisely <strong>+10.56 seconds</strong>. 
              The embedded microcontroller enforces a watchdog timer: if a mobile client connects, reads characteristics, but fails to 
              submit an authenticated, server-signed session ticket within 10 seconds, the hardware forcibly resets the link.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-amber-300/80">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Swift app must pipeline reads and auth &lt; 5s
              </span>
              <span className="flex items-center gap-1">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Unauthenticated idle links are rejected
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search log entries, bytes, UUIDs..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-4 h-4 text-slate-500 mr-1 hidden sm:block" />
          {[
            { id: 'all', label: 'All Events (22)' },
            { id: 'read', label: 'Reads (12)' },
            { id: 'discovery', label: 'Discovery (5)' },
            { id: 'connection', label: 'Connection (3)' },
            { id: 'disconnect', label: 'Disconnect (1)' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilterType(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                filterType === f.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline Stream */}
      <div className="relative border-l-2 border-slate-800 ml-4 sm:ml-8 space-y-4 py-2">
        {filteredLogs.map((item) => {
          const isWarning = item.isWarning;
          const isRead = item.type === 'read';
          const isDiscovery = item.type === 'discovery';
          const isParam = item.type === 'parameter';

          return (
            <div key={item.id} className="relative pl-6 sm:pl-8 group">
              {/* Timeline Dot */}
              <div
                className={`absolute -left-[9px] top-4 w-4 h-4 rounded-full border-2 transition-transform group-hover:scale-125 ${
                  isWarning
                    ? 'bg-rose-500 border-rose-900'
                    : isRead
                    ? 'bg-emerald-500 border-slate-950'
                    : isDiscovery
                    ? 'bg-cyan-500 border-slate-950'
                    : isParam
                    ? 'bg-indigo-500 border-slate-950'
                    : 'bg-blue-500 border-slate-950'
                }`}
              />

              {/* Event Card */}
              <div
                className={`p-4 rounded-xl border transition-all ${
                  isWarning
                    ? 'bg-rose-950/20 border-rose-800/60 text-rose-200'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                      #{item.stepNumber}
                    </span>
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded ${
                        isWarning
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : isRead
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : isDiscovery
                          ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30'
                          : 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                      }`}
                    >
                      {item.type}
                    </span>
                    <h4 className="font-semibold text-sm sm:text-base text-white">{item.summary}</h4>
                  </div>

                  {/* Timing Badges */}
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                    <span className="flex items-center gap-1 text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-blue-400" />
                      {item.timestamp}
                    </span>
                    <span className="text-slate-600">|</span>
                    <span className="text-cyan-400">Δ {item.deltaPrev}</span>
                    <span className="text-slate-600">|</span>
                    <span className="text-slate-300 font-semibold">{item.deltaConnect}</span>
                  </div>
                </div>

                {/* Target UUID & Notes */}
                {item.targetUuid && (
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-mono text-slate-400">
                    <ArrowRight className="w-3 h-3 text-slate-600" />
                    <span>UUID:</span>
                    <code className="text-cyan-300 select-all">{item.targetUuid}</code>
                  </div>
                )}

                {/* Raw Bytes & Parsed Box */}
                {item.rawBytesHex && (
                  <div className="mt-3 p-3 rounded-lg bg-slate-950/90 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">
                        Raw Bytes ({item.byteCount} {item.byteCount === 1 ? 'byte' : 'bytes'})
                      </span>
                      <code className="text-xs font-mono text-amber-300 select-all break-all">
                        {item.rawBytesHex}
                      </code>
                    </div>
                    <div className="sm:col-span-6">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">
                        Interpreted Semantics
                      </span>
                      <span className="text-xs text-slate-300">{item.parsedData}</span>
                    </div>
                  </div>
                )}

                {/* Engineering Notes */}
                {item.notes && (
                  <div className="mt-2 text-xs text-slate-400 italic">
                    <span className="text-slate-500 font-normal">Protocol context:</span> {item.notes}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
