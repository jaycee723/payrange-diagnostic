import React, { useState } from 'react';
import { Eye, Image as ImageIcon, ExternalLink, ShieldCheck, Layers, X } from 'lucide-react';

interface CapturedImage {
  id: string;
  filename: string;
  path: string;
  title: string;
  category: 'GATT Profile' | 'Access Records' | 'Advertisement' | 'Device Info';
  description: string;
  extractedFields: string[];
}

export const REFERENCE_IMAGES: CapturedImage[] = [
  {
    id: 'IMG_1046',
    filename: 'IMG_1046_b34a6d80.jpeg',
    path: '/assets/aistudio/IMG_1046_b34a6d80.jpeg',
    title: 'Access Records — Repetitive Capability Reads',
    category: 'Access Records',
    description: 'Shows iOS app reading capability vector 0x03000218001A001C001D001F0021002200 four consecutive times between 09:01:20 and 09:01:45.',
    extractedFields: [
      'Value: 0x03000218001A001C001D001F0021002200',
      'Action: Read',
      'Timestamps: 09:01:20, 09:01:40, 09:01:44, 09:01:45',
    ],
  },
  {
    id: 'IMG_1044',
    filename: 'IMG_1044_431382d1.jpeg',
    path: '/assets/aistudio/IMG_1044_431382d1.jpeg',
    title: 'BlueRadios 00001016 Serial Service & L2CAP',
    category: 'GATT Profile',
    description: 'Captures Service 00001016-D102-11E1-9B23-00025B00A5A5 with characteristics 1013 (01), 1018 (<Not Readable>), 1014 (<Not Readable>), 1011 (07).',
    extractedFields: [
      'Char 1013: 01 (Read, Write)',
      'Char 1018: Write Only',
      'Char 1014: Read, Notify',
      'Char 1011: 07 (Read)',
      'L2CAP Channel Support: Present',
    ],
  },
  {
    id: 'IMG_1043',
    filename: 'IMG_1043_c32ddf70.jpeg',
    path: '/assets/aistudio/IMG_1043_c32ddf70.jpeg',
    title: 'Device Information Service (180A) Verification',
    category: 'Device Info',
    description: 'Device Information Service showing System ID 483B00FEFFE8797C, Software Revision Jul 26 2017, Firmware Revision 5, Manufacturer PayRange.',
    extractedFields: [
      'System ID: 483B00FEFFE8797C (MAC: 48:3B:00:E8:79:7C)',
      'Software Revision: Jul 26 2017',
      'Firmware Revision: 5',
      'Manufacturer Name: PayRange',
    ],
  },
  {
    id: 'IMG_1042',
    filename: 'IMG_1042_7126dca4.jpeg',
    path: '/assets/aistudio/IMG_1042_7126dca4.jpeg',
    title: 'Primary Application Service DA2B84F1 (Part 1)',
    category: 'GATT Profile',
    description: 'Displays GATT parameters (20 bytes write without response, 512 bytes with response) and characteristics 99564A02, A87988B9, BF03260C, 18CDA784.',
    extractedFields: [
      'MTU Limits: 20 bytes (unresp), 512 bytes (resp)',
      'Char 99564A02: 01000218... (Capability Map)',
      'Char A87988B9: 01 (Machine Ready Status)',
      'Char BF03260C: Write, Notify (Vend Activation Conduit)',
      'Char 18CDA784: 0000... (Challenge Nonce Register)',
    ],
  },
  {
    id: 'IMG_1041',
    filename: 'IMG_1041_83bc8eaf.jpeg',
    path: '/assets/aistudio/IMG_1041_83bc8eaf.jpeg',
    title: 'Primary Application Service DA2B84F1 (Part 2)',
    category: 'GATT Profile',
    description: 'Shows characteristics 0A1934F5 (value 00, Pulse / Vend interface) and FDD6B4D3 (value 01, Interlock healthy), plus System ID.',
    extractedFields: [
      'Char 0A1934F5: 00 (Pulse / Vend Register)',
      'Char FDD6B4D3: 01 (Hardware Interlock Active)',
      'System ID: 483B00FEFFE8797C',
    ],
  },
  {
    id: 'IMG_1040',
    filename: 'IMG_1040_5624e508.jpeg',
    path: '/assets/aistudio/IMG_1040_5624e508.jpeg',
    title: 'Initial Connection State & Characteristic Tree',
    category: 'GATT Profile',
    description: 'Initial state of Service DA2B84F1 when first connected (00:02 duration), before all values were cached.',
    extractedFields: [
      'Connection Duration: 00:02',
      'Unread Characteristic Descriptors',
    ],
  },
  {
    id: 'IMG_1038',
    filename: 'IMG_1038_63f5ab0b.jpeg',
    path: '/assets/aistudio/IMG_1038_63f5ab0b.jpeg',
    title: 'BLE Advertisement Packet & Signal Strength',
    category: 'Advertisement',
    description: 'Crucial advertisement packet capture: Local Name PayRange, Manufacturer Data 0x8500ff660e9c00010800d29eb6bd01, BlueRadios Inc (0085), RSSI -91 dBm.',
    extractedFields: [
      'Local Name: PayRange',
      'Manufacturer: BlueRadios, Inc. (0085)',
      'Manufacturer Data: 15 bytes (0x8500ff...)',
      'Advertised Service: DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
      'RSSI: -91 dBm',
    ],
  },
  {
    id: 'IMG_1036',
    filename: 'IMG_1036_3d8fefd3.jpeg',
    path: '/assets/aistudio/IMG_1036_3d8fefd3.jpeg',
    title: 'UTF-8 & Hex Raw Characteristic Breakdown',
    category: 'GATT Profile',
    description: 'Detailed characteristic property inspector with raw values and UTF8 parses for 180A and DA2B84F1 services.',
    extractedFields: [
      'System ID raw: cc6c02feffe8797c',
      'Firmware raw: 35 ("5")',
      'Software raw: 4a756c203236... ("Jul 26 2017")',
      'Manufacturer raw: 50617952616e6765 ("PayRange")',
    ],
  },
  {
    id: 'IMG_1035',
    filename: 'IMG_1035_8ee74d68.jpeg',
    path: '/assets/aistudio/IMG_1035_8ee74d68.jpeg',
    title: 'Custom Service DA2B84F1 Characteristic Dump',
    category: 'GATT Profile',
    description: 'Complete view of 0A1934F5, 18CDA784, 99564A02, A87988B9, BF03260C, FDD6B4D3 properties and raw values.',
    extractedFields: [
      'Detailed read/write permissions per characteristic',
      'Write Without Response capability mapping',
    ],
  },
  {
    id: 'IMG_1039',
    filename: 'IMG_1039_57f9ef58.jpeg',
    path: '/assets/aistudio/IMG_1039_57f9ef58.jpeg',
    title: 'BlueRadios 00001016 Characteristics Detail',
    category: 'GATT Profile',
    description: 'Detailed properties of 00001011 (07), 00001013 (01), 00001014 (empty), 00001018 (write only).',
    extractedFields: [
      'Modem Register 1011: 07',
      'Config Register 1013: 01',
      'RX Stream 1014: Read, Notify',
      'TX Stream 1018: Write Only',
    ],
  },
];

export const ReferenceImagesViewer: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeModalImage, setActiveModalImage] = useState<CapturedImage | null>(null);

  const filteredImages = REFERENCE_IMAGES.filter((img) =>
    selectedCategory === 'all' ? true : img.category === selectedCategory
  );

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950/40 to-slate-900 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-2">
            <Layers className="w-3.5 h-3.5" />
            10 Captured Hardware Evidence Screenshots
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Original nRF Connect / iOS BLE Capture Evidence
          </h2>
          <p className="text-sm text-slate-300 mt-1 max-w-3xl">
            Direct high-fidelity captures of the BluKey device advertising, GATT service hierarchy, 
            system ID, capability descriptors, and access logs.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['all', 'GATT Profile', 'Advertisement', 'Device Info', 'Access Records'].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat === 'all' ? 'All (10)' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Screenshots */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredImages.map((img) => (
          <div
            key={img.id}
            className="rounded-2xl border border-slate-800 bg-slate-950/80 overflow-hidden shadow-xl hover:border-slate-700 transition-all flex flex-col"
          >
            {/* Image Preview Container */}
            <div
              onClick={() => setActiveModalImage(img)}
              className="relative h-64 bg-slate-900 flex items-center justify-center overflow-hidden cursor-pointer group"
            >
              <img
                src={img.path}
                alt={img.title}
                className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <span className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold shadow-lg flex items-center gap-1.5">
                  <Eye className="w-4 h-4" /> Click to Enlarge
                </span>
              </div>
              <span className="absolute top-3 left-3 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-950/80 text-cyan-300 border border-slate-800">
                {img.id}
              </span>
            </div>

            {/* Content Details */}
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">
                    {img.category}
                  </span>
                  <code className="text-[10px] text-slate-500 font-mono truncate max-w-[130px]">
                    {img.filename}
                  </code>
                </div>
                <h3 className="font-bold text-white text-sm line-clamp-1">{img.title}</h3>
                <p className="text-xs text-slate-300 mt-1 line-clamp-2">{img.description}</p>
              </div>

              {/* Extracted Fields */}
              <div className="pt-2 border-t border-slate-800/80 space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Extracted GATT Key Points
                </span>
                {img.extractedFields.map((field, idx) => (
                  <div key={idx} className="text-[11px] text-slate-300 font-mono flex items-start gap-1">
                    <span className="text-cyan-400">•</span>
                    <span className="truncate">{field}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Full-Screen Modal Preview */}
      {activeModalImage && (
        <div
          onClick={() => setActiveModalImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
              <div>
                <h3 className="text-base font-bold text-white">{activeModalImage.title}</h3>
                <span className="text-xs text-slate-400">{activeModalImage.filename}</span>
              </div>
              <button
                onClick={() => setActiveModalImage(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-auto flex items-center justify-center bg-slate-950/50">
              <img
                src={activeModalImage.path}
                alt={activeModalImage.title}
                className="max-h-[70vh] object-contain rounded-lg"
              />
            </div>

            <div className="p-4 border-t border-slate-800 bg-slate-950 text-xs text-slate-300 space-y-1">
              <strong className="text-white">Detailed Description:</strong>
              <p>{activeModalImage.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
