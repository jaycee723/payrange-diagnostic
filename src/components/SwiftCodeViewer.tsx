import React, { useState } from 'react';
import { Copy, Check, Download, FileCode, Info, Terminal } from 'lucide-react';
import { SWIFT_CODE_TEMPLATES, SwiftFileTemplate } from '../data/swiftCodeTemplates';

export const SwiftCodeViewer: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<SwiftFileTemplate>(SWIFT_CODE_TEMPLATES[0]);
  const [copied, setCopied] = useState<boolean>(false);

  const copyCode = () => {
    navigator.clipboard.writeText(selectedFile.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadFile = (file: SwiftFileTemplate) => {
    const blob = new Blob([file.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950/40 to-slate-900 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-2">
            <FileCode className="w-3.5 h-3.5" />
            Ready for Xcode &amp; Swift 5.9+ / 6.0
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            iOS Swift CoreBluetooth Implementation Suite
          </h2>
          <p className="text-sm text-slate-300 mt-1 max-w-3xl">
            Complete, runnable Swift files implementing CBCentralManager scanning, GATT characteristic parsing, 
            the 10-second watchdog timer, and a modern SwiftUI laundry control interface.
          </p>
        </div>

        <button
          onClick={() => downloadFile(selectedFile)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs sm:text-sm shadow-md shadow-blue-500/30 transition-all self-start md:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Download {selectedFile.filename}</span>
        </button>
      </div>

      {/* Info.plist reminder */}
      <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 flex items-start gap-3">
        <Info className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
        <div>
          <strong className="text-white">Xcode Configuration Requirement:</strong> In your iOS target's{' '}
          <code className="text-cyan-300 font-mono">Info.plist</code>, you must add{' '}
          <code className="text-amber-300 font-mono">NSBluetoothAlwaysUsageDescription</code> ("Used to discover and communicate with laundry appliances via Bluetooth") 
          and optionally enable <code className="text-amber-300 font-mono">bluetooth-central</code> in Background Modes if background cycle completion alerts are required.
        </div>
      </div>

      {/* File Selector Tabs & Code Container */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
        {/* Tab Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-4 py-2.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center space-x-1">
            {SWIFT_CODE_TEMPLATES.map((file) => {
              const isSelected = selectedFile.filename === file.filename;
              return (
                <button
                  key={file.filename}
                  onClick={() => setSelectedFile(file)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>{file.filename}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pl-4">
            <button
              onClick={copyCode}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-green-400" />
                  <span className="text-green-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Swift Code</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* File Description Header */}
        <div className="px-5 py-3 bg-slate-900/40 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[11px]">
              {selectedFile.category}
            </span>
            <span>{selectedFile.description}</span>
          </div>
          <span className="font-mono text-slate-500 hidden sm:inline">
            {selectedFile.code.split('\n').length} lines
          </span>
        </div>

        {/* Code Content */}
        <div className="p-4 sm:p-6 overflow-x-auto bg-slate-950 font-mono text-xs text-slate-200 leading-relaxed max-h-[600px] overflow-y-auto">
          <pre className="text-emerald-400/90 whitespace-pre">
            {selectedFile.code}
          </pre>
        </div>
      </div>
    </div>
  );
};
