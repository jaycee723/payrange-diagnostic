import { DeviceMetadata, GattServiceInfo } from '../types/blukey';

export const BLUKEY_METADATA: DeviceMetadata = {
  localName: 'PayRange',
  systemId: '483B00FEFFE8797C',
  macAddress: '48:3B:00:E8:79:7C',
  firmwareRevision: '5',
  softwareRevision: 'Jul 26 2017',
  manufacturerName: 'PayRange',
  chipsetManufacturer: 'BlueRadios, Inc.',
  chipsetCompanyId: '0x0085',
  advertisementManufacturerHex: '0x8500ff660e9c00010800d29eb6bd01',
  rssiSample: -91,
  coreBluetoothIdentifier: 'EE80B243-CD8D-4B3E-25F5-38B8ED4AD002',
  connectionWatchdogLimitSec: 10.56,
};

export const BLUKEY_GATT_SERVICES: GattServiceInfo[] = [
  {
    uuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
    name: 'PayRange Primary Application & Transaction Service',
    type: 'Application',
    description:
      'Primary proprietary 128-bit BLE service advertised by BluKey. Governs session handshakes, machine capability vectors, transaction tokens, and controller activation commands.',
    characteristics: [
      {
        uuid: '99564A02-DC01-4D3C-B04E-3BB1EF0571B2',
        name: 'Machine Capability Map & Feature Vector',
        shortName: 'Capability Vector',
        properties: ['Read'],
        serviceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
        capturedValueHex: '01000218001A001C001D001F0021002200',
        parsedDescription:
          '17-byte capability descriptor: Header 0x01, Machine Subtype 0x00, Supported Command Offsets: [0x0218, 0x001A, 0x001C, 0x001D, 0x001F, 0x0021, 0x0022]. Represents supported laundry cycles (Delicate, Normal, Heavy, Hot/Cold, Spin, Extra Rinse).',
        byteLength: 17,
        details:
          'Observed being read repetitively in Access Records during app discovery. Used by mobile app to configure user UI prices and available cycle buttons.',
        exampleSwiftAccess:
          'peripheral.readValue(for: capabilityCharacteristic)',
      },
      {
        uuid: 'A87988B9-694C-479C-900E-95DFA6C00A24',
        name: 'Machine Operational Status & Ready Flag',
        shortName: 'Status Register',
        properties: ['Read', 'Write', 'Notify', 'Write Without Response'],
        serviceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
        capturedValueHex: '01',
        parsedDescription:
          '0x01: Machine Ready / Idle Standby. (0x00 indicates Machine In Use / Busy / Door Open).',
        byteLength: 1,
        details:
          'Read immediately on connection. The app monitors notifications on this characteristic to detect when the machine finishes or if another user has started a cycle.',
        exampleSwiftAccess:
          'peripheral.setNotifyValue(true, for: statusCharacteristic)',
      },
      {
        uuid: 'BF03260C-7205-4C25-AF43-93B1C299D159',
        name: 'Machine Activation Pipe & Cryptographic Ticket Ingest',
        shortName: 'Command / Ticket Pipe',
        properties: ['Write', 'Notify', 'Write Without Response'],
        serviceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
        capturedValueHex: '<Not Readable - Write Only>',
        parsedDescription:
          'Write-only command conduit. Ingests the server-signed transaction token and vend authorization payload. Returns notify status acknowledgment.',
        byteLength: 20,
        writeLimit: {
          withResponse: 512,
          withoutResponse: 20,
        },
        details:
          'Protected by mutual authentication. The BluKey micro-controller verifies the cloud HMAC/AES signature against its embedded hardware secret before pulsing the washer/dryer relay.',
        securityNotes:
          'Direct write of unverified bytes will be rejected with an authorization fault. Requires valid session challenge response.',
        exampleSwiftAccess:
          'peripheral.writeValue(signedTicketData, for: commandCharacteristic, type: .withResponse)',
      },
      {
        uuid: '18CDA784-4BD3-4370-85BB-BFED91EC86AF',
        name: 'Cryptographic Nonce & Challenge Register',
        shortName: 'Challenge Nonce',
        properties: ['Read', 'Notify'],
        serviceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
        capturedValueHex: '0000000000000000000000000000000000000000',
        parsedDescription:
          '20-byte session nonce buffer. Initialized to zeros until a transaction session is requested, whereupon the BluKey hardware generates an ephemeral pseudo-random challenge.',
        byteLength: 20,
        details:
          'Crucial security anchor: Prevents replay attacks. The iOS app reads this nonce and transmits it to the backend server to mint a single-use signed vend token.',
        securityNotes:
          'Because this nonce changes dynamically per transaction, replaying previously captured BLE write packets is thwarted at the hardware level.',
        exampleSwiftAccess:
          'peripheral.readValue(for: nonceCharacteristic)',
      },
      {
        uuid: '0A1934F5-24B8-4F13-9842-37BB167C6AFF',
        name: 'Pulse / Vend Interface Control',
        shortName: 'Pulse / Vend Register',
        properties: ['Read', 'Write', 'Notify', 'Write Without Response'],
        serviceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
        capturedValueHex: '00',
        parsedDescription:
          '0x00: Quiescent state. Pulses high or emits transaction code when relay is tripped for coin-drop emulation.',
        byteLength: 1,
        details:
          'Interprets multi-drop bus (MDB) coin-line pulses for commercial washers and dryers. Value reflects pulse duration code or error state.',
        exampleSwiftAccess:
          'peripheral.readValue(for: pulseCharacteristic)',
      },
      {
        uuid: 'FDD6B4D3-046D-4330-BDEC-1FD0C90CB43B',
        name: 'Hardware Interlock & Relay State Acknowledgment',
        shortName: 'Interlock State',
        properties: ['Read', 'Notify'],
        serviceUuid: 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079',
        capturedValueHex: '01',
        parsedDescription:
          '0x01: Controller Link Active & Optocoupler Ready. Confirms physical wiring link to washer/dryer mainboard is healthy.',
        byteLength: 1,
        details:
          'Prevents user charging if physical machine harness is unplugged or experiencing error code on machine display.',
        exampleSwiftAccess:
          'peripheral.readValue(for: interlockCharacteristic)',
      },
    ],
  },
  {
    uuid: '0000180A-0000-1000-8000-00805F9B34FB',
    name: 'Device Information Service (Standard BLE 180A)',
    type: 'Device Information',
    description:
      'Standard Bluetooth SIG Device Information Service providing hardware identification, revisions, and manufacturer credentials.',
    characteristics: [
      {
        uuid: '00002A23-0000-1000-8000-00805F9B34FB',
        name: 'System ID',
        shortName: 'System ID (2A23)',
        properties: ['Read'],
        serviceUuid: '0000180A-0000-1000-8000-00805F9B34FB',
        capturedValueHex: '483B00FEFFE8797C',
        parsedDescription:
          'IEEE 11073-20601 EUI-64 format. Decodes to MAC Address 48:3B:00:E8:79:7C (OUI 48:3B:00 registered to BlueRadios, Inc.).',
        byteLength: 8,
        details:
          'Uniquely identifies this individual BluKey peripheral. Used by backend database to map to a specific laundry room, washer #, and price table.',
        exampleSwiftAccess:
          'peripheral.readValue(for: systemIdChar)',
      },
      {
        uuid: '00002A26-0000-1000-8000-00805F9B34FB',
        name: 'Firmware Revision String',
        shortName: 'Firmware Rev (2A26)',
        properties: ['Read'],
        serviceUuid: '0000180A-0000-1000-8000-00805F9B34FB',
        capturedValueHex: '35',
        parsedDescription: 'ASCII string: "5"',
        byteLength: 1,
        details: 'Hardware firmware build version deployed on the BlueRadios microcontroller.',
        exampleSwiftAccess: 'peripheral.readValue(for: firmwareChar)',
      },
      {
        uuid: '00002A28-0000-1000-8000-00805F9B34FB',
        name: 'Software Revision String',
        shortName: 'Software Rev (2A28)',
        properties: ['Read'],
        serviceUuid: '0000180A-0000-1000-8000-00805F9B34FB',
        capturedValueHex: '4A756C2032362032303137',
        parsedDescription: 'ASCII string: "Jul 26 2017"',
        byteLength: 11,
        details: 'Firmware image compilation release date timestamp.',
        exampleSwiftAccess: 'peripheral.readValue(for: softwareChar)',
      },
      {
        uuid: '00002A29-0000-1000-8000-00805F9B34FB',
        name: 'Manufacturer Name String',
        shortName: 'Manufacturer (2A29)',
        properties: ['Read'],
        serviceUuid: '0000180A-0000-1000-8000-00805F9B34FB',
        capturedValueHex: '50617952616E6765',
        parsedDescription: 'ASCII string: "PayRange"',
        byteLength: 8,
        details: 'OEM Vendor branding reported over standard GATT characteristic.',
        exampleSwiftAccess: 'peripheral.readValue(for: manufacturerChar)',
      },
    ],
  },
  {
    uuid: '00001016-D102-11E1-9B23-00025B00A5A5',
    name: 'BlueRadios nBlue Serial Port & AT Modem Service',
    type: 'UART Modem / Hardware',
    description:
      'Proprietary serial bridge service provided by BlueRadios nBlue Bluetooth Smart module. Used for hardware diagnostics, AT command modem control, and low-level firmware maintenance.',
    characteristics: [
      {
        uuid: '00001011-D102-11E1-9B23-00025B00A5A5',
        name: 'Modem Status & Carrier Detect Register',
        shortName: 'Modem Status (1011)',
        properties: ['Read'],
        serviceUuid: '00001016-D102-11E1-9B23-00025B00A5A5',
        capturedValueHex: '07',
        parsedDescription:
          '0x07 (binary 00000111): Bits 0, 1, 2 set. Indicates Data Carrier Detect (DCD), Data Set Ready (DSR), and Clear To Send (CTS) active.',
        byteLength: 1,
        details: 'Hardware status lines for the serial UART bridge connecting the BLE SoC to the laundry appliance optocouplers.',
        exampleSwiftAccess: 'peripheral.readValue(for: modemStatusChar)',
      },
      {
        uuid: '00001013-D102-11E1-9B23-00025B00A5A5',
        name: 'Baud Rate & Serial Flow Control Config',
        shortName: 'UART Config (1013)',
        properties: ['Read', 'Write'],
        serviceUuid: '00001016-D102-11E1-9B23-00025B00A5A5',
        capturedValueHex: '01',
        parsedDescription:
          '0x01: Standard 9600 / 115200 baud UART mode with hardware RTS/CTS flow control enabled.',
        byteLength: 1,
        details: 'Configures internal UART link speed between Bluetooth module and machine controller.',
        exampleSwiftAccess: 'peripheral.readValue(for: uartConfigChar)',
      },
      {
        uuid: '00001014-D102-11E1-9B23-00025B00A5A5',
        name: 'Serial Data RX Notification Stream',
        shortName: 'Serial RX (1014)',
        properties: ['Read', 'Notify'],
        serviceUuid: '00001016-D102-11E1-9B23-00025B00A5A5',
        capturedValueHex: '0 byte(s): ∅',
        parsedDescription:
          'Empty buffer when idle. Streams asynchronous diagnostic responses or ASCII serial feedback when AT commands or diagnostics are invoked.',
        byteLength: 0,
        details: 'Read in connection log returned 0 bytes because no diagnostic stream was open.',
        exampleSwiftAccess: 'peripheral.setNotifyValue(true, for: serialRxChar)',
      },
      {
        uuid: '00001018-D102-11E1-9B23-00025B00A5A5',
        name: 'Serial Data TX / Command Input Pipe',
        shortName: 'Serial TX (1018)',
        properties: ['Write'],
        serviceUuid: '00001016-D102-11E1-9B23-00025B00A5A5',
        capturedValueHex: '<Not Readable - Write Only>',
        parsedDescription:
          'Transmits raw serial commands or BlueRadios AT commands directly to the embedded controller.',
        byteLength: 20,
        writeLimit: {
          withResponse: 512,
          withoutResponse: 20,
        },
        details: 'Used during manufacturing factory provisioning or technician handheld testing.',
        exampleSwiftAccess:
          'peripheral.writeValue(data, for: serialTxChar, type: .withResponse)',
      },
    ],
  },
];
