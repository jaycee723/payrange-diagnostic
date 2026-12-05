import React, { useState } from 'react';
import { Layers, Cpu, Radio, Image as ImageIcon } from 'lucide-react';
import { GattExplorer } from './GattExplorer';
import { ArchitectureDiagram } from './ArchitectureDiagram';
import { LogTimelineViewer } from './LogTimelineViewer';
import { ReferenceImagesViewer } from './ReferenceImagesViewer';

type ReferenceSubTab = 'architecture' | 'gatt' | 'timeline' | 'screenshots';

export const ReferenceLibrary: React.FC = () => {
  const [subTab, setSubTab] = useState<ReferenceSubTab>('architecture');

  return (
    <div className="space-y-5">
      {/* Clean Secondary Navigation for Engineering Reference Artifacts */}
      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-2xl bg-slate-900/80 border border-slate-800">
        {[
          { id: 'architecture', label: 'System & Security Map', icon: Cpu },
          { id: 'gatt', label: 'GATT Reference (3 Services)', icon: Layers },
          { id: 'timeline', label: 'Captured Log Trace', icon: Radio },
          { id: 'screenshots', label: 'Captured Evidence (10)', icon: ImageIcon },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSubTab(item.id as ReferenceSubTab)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'architecture' && <ArchitectureDiagram />}
      {subTab === 'gatt' && <GattExplorer />}
      {subTab === 'timeline' && <LogTimelineViewer />}
      {subTab === 'screenshots' && <ReferenceImagesViewer />}
    </div>
  );
};
