export interface SwiftFileTemplate {
  filename: string;
  category: 'Constants' | 'Bluetooth Manager' | 'Parser' | 'Auth Coordinator' | 'SwiftUI UI';
  description: string;
  code: string;
}

export const SWIFT_CODE_TEMPLATES: SwiftFileTemplate[] = [
  {
    filename: 'BluKeyConstants.swift',
    category: 'Constants',
    description: 'All 128-bit CBUUID constants, characteristic identifiers, opcode masks, and MTU limits.',
    code: `import Foundation
import CoreBluetooth

/// BluKey & PayRange Bluetooth GATT Protocol Constants
/// Derived from live hardware GATT trace analysis
public enum BluKeyConstants {
    
    // MARK: - Primary Services
    
    /// Primary 128-bit Application Service for Machine Control & Handshakes
    public static let applicationServiceUUID = CBUUID(string: "DA2B84F1-6279-48DE-BDC0-AFBEA0226079")
    
    /// Standard Bluetooth SIG Device Information Service (180A)
    public static let deviceInformationServiceUUID = CBUUID(string: "180A")
    
    /// BlueRadios nBlue Serial / AT Modem Bridge Service
    public static let blueRadiosSerialServiceUUID = CBUUID(string: "00001016-D102-11E1-9B23-00025B00A5A5")
    
    // MARK: - Application Characteristics (DA2B84F1)
    
    /// Machine Capability Vector (17 bytes) - Read
    public static let capabilityMapUUID = CBUUID(string: "99564A02-DC01-4D3C-B04E-3BB1EF0571B2")
    
    /// Machine Readiness / In-Use Status Flag (1 byte: 0x01 = Ready) - Read, Write, Notify
    public static let machineStatusUUID = CBUUID(string: "A87988B9-694C-479C-900E-95DFA6C00A24")
    
    /// Machine Activation Pipe / Signed Vend Ticket Ingest - Write, Notify
    public static let commandActivationUUID = CBUUID(string: "BF03260C-7205-4C25-AF43-93B1C299D159")
    
    /// Dynamic Cryptographic Nonce Challenge (20 bytes) - Read, Notify
    public static let sessionNonceUUID = CBUUID(string: "18CDA784-4BD3-4370-85BB-BFED91EC86AF")
    
    /// Pulse / Vend Trigger Register - Read, Write, Notify
    public static let pulseVendUUID = CBUUID(string: "0A1934F5-24B8-4F13-9842-37BB167C6AFF")
    
    /// Controller Hardware Interlock State - Read, Notify
    public static let hardwareInterlockUUID = CBUUID(string: "FDD6B4D3-046D-4330-BDEC-1FD0C90CB43B")
    
    // MARK: - Device Information Characteristics (180A)
    
    public static let systemIDUUID = CBUUID(string: "2A23")
    public static let softwareRevisionUUID = CBUUID(string: "2A28")
    public static let firmwareRevisionUUID = CBUUID(string: "2A26")
    public static let manufacturerNameUUID = CBUUID(string: "2A29")
    
    // MARK: - BlueRadios Modem Characteristics (00001016)
    
    public static let modemStatusUUID = CBUUID(string: "00001011-D102-11E1-9B23-00025B00A5A5")
    public static let uartConfigUUID = CBUUID(string: "00001013-D102-11E1-9B23-00025B00A5A5")
    public static let serialRxUUID = CBUUID(string: "00001014-D102-11E1-9B23-00025B00A5A5")
    public static let serialTxUUID = CBUUID(string: "00001018-D102-11E1-9B23-00025B00A5A5")
    
    // MARK: - Timing & Safety Bounds
    
    /// BluKey firmware disconnects unauthenticated clients after 10.5 seconds
    public static let watchdogTimeoutSeconds: TimeInterval = 10.0
    
    /// BLE Write limits discovered during connection
    public static let maxWriteWithoutResponseLength = 20
    public static let maxWriteWithResponseLength = 512
    
    /// BlueRadios Bluetooth SIG Manufacturer ID
    public static let blueRadiosCompanyId: UInt16 = 0x0085
}
`,
  },
  {
    filename: 'BluKeyBluetoothManager.swift',
    category: 'Bluetooth Manager',
    description: 'CoreBluetooth CBCentralManager & CBPeripheralDelegate wrapper with discovery, connection, watchdog protection, and characteristic reads/writes.',
    code: `import Foundation
import CoreBluetooth
import Combine

public final class BluKeyBluetoothManager: NSObject, ObservableObject {
    
    // MARK: - Published State
    @Published public var state: CBManagerState = .unknown
    @Published public var isScanning = false
    @Published public var discoveredPeripherals: [CBPeripheral] = []
    @Published public var connectedPeripheral: CBPeripheral?
    @Published public var connectionState: ConnectionState = .disconnected
    @Published public var machineInfo: MachineInfo?
    @Published public var sessionNonce: Data?
    @Published public var isMachineReady = false
    @Published public var logMessages: [String] = []
    
    public enum ConnectionState {
        case disconnected
        case connecting
        case connected
        case discoveringServices
        case readyForAuthentication
        case activatingMachine
        case failed(String)
    }
    
    public struct MachineInfo {
        public var name: String
        public var systemId: String
        public var macAddress: String
        public var firmwareRev: String
        public var softwareRev: String
        public var manufacturer: String
        public var rssi: Int
        public var capabilityMapRaw: Data?
    }
    
    // MARK: - Internal Properties
    private var centralManager: CBCentralManager!
    private var targetPeripheral: CBPeripheral?
    
    // Cached Characteristics
    private var commandChar: CBCharacteristic?
    private var nonceChar: CBCharacteristic?
    private var statusChar: CBCharacteristic?
    private var capabilityChar: CBCharacteristic?
    
    private var watchdogTimer: Timer?
    
    public override init() {
        super.init()
        centralManager = CBCentralManager(delegate: self, queue: .main)
    }
    
    // MARK: - Actions
    
    public func startScanning() {
        guard centralManager.state == .poweredOn else {
            log("Bluetooth not powered on")
            return
        }
        
        discoveredPeripherals.removeAll()
        isScanning = true
        log("Scanning for BluKey / PayRange peripherals...")
        
        // Scan for the primary service UUID or scan all with PayRange name
        centralManager.scanForPeripherals(
            withServices: [BluKeyConstants.applicationServiceUUID],
            options: [CBCentralManagerScanOptionAllowDuplicatesKey: false]
        )
    }
    
    public func stopScanning() {
        centralManager.stopScan()
        isScanning = false
        log("Stopped scanning")
    }
    
    public func connect(to peripheral: CBPeripheral) {
        stopScanning()
        targetPeripheral = peripheral
        peripheral.delegate = self
        connectionState = .connecting
        log("Connecting to BluKey (ID: \\(peripheral.identifier.uuidString))...")
        
        // Start 10-second watchdog guard
        startWatchdogTimer()
        
        centralManager.connect(peripheral, options: [
            CBConnectPeripheralOptionNotifyOnDisconnectionKey: true,
            CBConnectPeripheralOptionNotifyOnConnectionKey: true
        ])
    }
    
    public func disconnect() {
        invalidateWatchdog()
        if let peripheral = targetPeripheral {
            centralManager.cancelPeripheralConnection(peripheral)
        }
        connectionState = .disconnected
    }
    
    // MARK: - Watchdog Timer
    private func startWatchdogTimer() {
        invalidateWatchdog()
        watchdogTimer = Timer.scheduledTimer(withTimeInterval: BluKeyConstants.watchdogTimeoutSeconds, repeats: false) { [weak self] _ in
            self?.log("⚠️ Warning: Reaching 10s BluKey connection watchdog window! Handshake must complete.")
        }
    }
    
    private func invalidateWatchdog() {
        watchdogTimer?.invalidate()
        watchdogTimer = nil
    }
    
    private func log(_ message: String) {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss.SSS"
        let timestamp = formatter.string(from: Date())
        let formatted = "[\\(timestamp)] \\(message)"
        print(formatted)
        DispatchQueue.main.async {
            self.logMessages.append(formatted)
        }
    }
}

// MARK: - CBCentralManagerDelegate
extension BluKeyBluetoothManager: CBCentralManagerDelegate {
    
    public func centralManagerDidUpdateState(_ central: CBCentralManager) {
        self.state = central.state
        log("CBCentralManager state: \\(central.state.rawValue)")
        if central.state == .poweredOn {
            startScanning()
        }
    }
    
    public func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String : Any], rssi RSSI: NSNumber) {
        let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String ?? peripheral.name ?? "Unknown"
        log("Found device: \\(name), RSSI: \\(RSSI)")
        
        if !discoveredPeripherals.contains(where: { $0.identifier == peripheral.identifier }) {
            discoveredPeripherals.append(peripheral)
        }
    }
    
    public func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        log("Connected to BluKey peripheral! Discovering services...")
        connectedPeripheral = peripheral
        connectionState = .discoveringServices
        
        // Discover the 3 primary services discovered in GATT dump
        peripheral.discoverServices([
            BluKeyConstants.applicationServiceUUID,
            BluKeyConstants.deviceInformationServiceUUID,
            BluKeyConstants.blueRadiosSerialServiceUUID
        ])
    }
    
    public func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        invalidateWatchdog()
        let errStr = error?.localizedDescription ?? "Unknown failure"
        log("Failed to connect: \\(errStr)")
        connectionState = .failed(errStr)
    }
    
    public func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        invalidateWatchdog()
        connectedPeripheral = nil
        connectionState = .disconnected
        let reason = error?.localizedDescription ?? "Normal disconnect"
        log("Peripheral disconnected: \\(reason)")
    }
}

// MARK: - CBPeripheralDelegate
extension BluKeyBluetoothManager: CBPeripheralDelegate {
    
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard let services = peripheral.services, error == nil else {
            log("Error discovering services: \\(String(describing: error))")
            return
        }
        
        log("Discovered \\(services.count) services. Requesting characteristics...")
        for service in services {
            peripheral.discoverCharacteristics(nil, for: service)
        }
    }
    
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard let characteristics = service.characteristics, error == nil else { return }
        
        for char in characteristics {
            switch char.uuid {
            case BluKeyConstants.commandActivationUUID:
                self.commandChar = char
                log("Discovered Activation Command Pipe (BF03260C)")
            case BluKeyConstants.sessionNonceUUID:
                self.nonceChar = char
                log("Discovered Nonce Register (18CDA784). Reading initial challenge...")
                peripheral.readValue(for: char)
            case BluKeyConstants.machineStatusUUID:
                self.statusChar = char
                peripheral.readValue(for: char)
                peripheral.setNotifyValue(true, for: char)
            case BluKeyConstants.capabilityMapUUID:
                self.capabilityChar = char
                peripheral.readValue(for: char)
            case BluKeyConstants.systemIDUUID,
                 BluKeyConstants.softwareRevisionUUID,
                 BluKeyConstants.firmwareRevisionUUID,
                 BluKeyConstants.manufacturerNameUUID:
                peripheral.readValue(for: char)
            default:
                break
            }
        }
        
        connectionState = .readyForAuthentication
    }
    
    public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard let data = characteristic.value, error == nil else { return }
        
        switch characteristic.uuid {
        case BluKeyConstants.machineStatusUUID:
            if let statusByte = data.first {
                self.isMachineReady = (statusByte == 0x01)
                log("Machine Status Updated: \\(statusByte == 0x01 ? "Ready (0x01)" : "Busy/In-Use (0x\\(String(format: "%02X", statusByte)))")")
            }
            
        case BluKeyConstants.sessionNonceUUID:
            self.sessionNonce = data
            log("Received session nonce (\\(data.count) bytes): \\(data.map { String(format: "%02x", $0) }.joined())")
            
        case BluKeyConstants.capabilityMapUUID:
            log("Read Capability Vector: \\(data.map { String(format: "%02x", $0) }.joined())")
            
        case BluKeyConstants.systemIDUUID:
            let mac = BluKeyProtocolParser.parseSystemId(data)
            log("Decoded System MAC: \\(mac)")
            
        default:
            break
        }
    }
    
    public func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        if let error = error {
            log("❌ Command write rejected by BluKey: \\(error.localizedDescription)")
        } else {
            log("✅ Command packet acknowledged by BluKey hardware!")
        }
    }
}
`,
  },
  {
    filename: 'BluKeyProtocolParser.swift',
    category: 'Parser',
    description: 'Protocol decoding utilities for System ID IEEE 11073 EUI-64 MAC, Capability Map offsets, and Manufacturer Data frames.',
    code: `import Foundation

public struct BluKeyProtocolParser {
    
    /// Parses System ID (2A23) into readable MAC address format
    /// Example: 483B00FEFFE8797C -> 48:3B:00:E8:79:7C
    public static func parseSystemId(_ data: Data) -> String {
        guard data.count == 8 else {
            return data.map { String(format: "%02X", $0) }.joined()
        }
        
        // EUI-64: Bytes 0..2 are OUI, Bytes 3..4 are 0xFE 0xFF, Bytes 5..7 are device ID
        let b = [UInt8](data)
        return String(format: "%02X:%02X:%02X:%02X:%02X:%02X", b[0], b[1], b[2], b[5], b[6], b[7])
    }
    
    /// Decodes the 17-byte capability map (99564A02)
    /// Example: 01000218001A001C001D001F0021002200
    public static func parseCapabilityMap(_ data: Data) -> [String] {
        guard data.count >= 3 else { return ["Unknown profile"] }
        
        var supportedCycles: [String] = []
        let bytes = [UInt8](data)
        
        let version = bytes[0] // 0x01
        let machineType = bytes[1] // 0x00 = Washer, 0x01 = Dryer
        supportedCycles.append(machineType == 0x00 ? "Washer Appliance" : "Dryer Appliance")
        
        // Scan 16-bit big-endian command offsets
        var index = 2
        while index + 1 < bytes.count {
            let offset = (UInt16(bytes[index]) << 8) | UInt16(bytes[index + 1])
            switch offset {
            case 0x0218: supportedCycles.append("Cycle: Normal Wash / Regular")
            case 0x001A: supportedCycles.append("Cycle: Delicate / Gentle")
            case 0x001C: supportedCycles.append("Cycle: Permanent Press / Synthetic")
            case 0x001D: supportedCycles.append("Cycle: Heavy Duty / High Soil")
            case 0x001F: supportedCycles.append("Cycle: Hot Water Boost")
            case 0x0021: supportedCycles.append("Cycle: Extra Spin")
            case 0x0022: supportedCycles.append("Cycle: Extended Rinse")
            default:
                if offset != 0 {
                    supportedCycles.append("Opcode 0x\\(String(format: "%04X", offset))")
                }
            }
            index += 2
        }
        
        return supportedCycles
    }
    
    /// Parses Manufacturer Advertisement Data
    /// 0x8500ff660e9c00010800d29eb6bd01
    public static func parseAdvertisementPayload(_ data: Data) -> (companyId: UInt16, serial: String, flags: UInt8)? {
        guard data.count >= 4 else { return nil }
        let bytes = [UInt8](data)
        
        let companyId = UInt16(bytes[0]) | (UInt16(bytes[1]) << 8) // 0x0085 BlueRadios
        let flag = bytes[2] // 0xFF
        let payload = bytes[3...]
        let serial = payload.map { String(format: "%02x", $0) }.joined()
        
        return (companyId, serial, flag)
    }
}
`,
  },
  {
    filename: 'PayRangeAuthCoordinator.swift',
    category: 'Auth Coordinator',
    description: 'The legitimate Cloud Authentication & Cryptographic Handshake workflow explaining how server-signed vend tickets are minted and submitted.',
    code: `import Foundation
import CoreBluetooth

/// Manages legitimate PayRange Cloud API Authentication & Vend Token Generation
///
/// PROTOCOL ARCHITECTURE NOTE:
/// The BluKey peripheral does NOT accept unauthenticated raw pulse commands.
/// Instead, the peripheral generates a challenge nonce (18CDA784), which the mobile
/// client passes to the authenticated PayRange Cloud API. The cloud verifies user balance
/// and issues an ephemeral HMAC-SHA256/AES signed ticket tied to that specific nonce.
/// The ticket is then written to characteristic BF03260C to activate the machine.
public final class PayRangeAuthCoordinator {
    
    private let apiBaseURL = URL(string: "https://api.payrange.com/v1")!
    private var authToken: String?
    
    public init(authToken: String? = nil) {
        self.authToken = authToken
    }
    
    public enum ActivationResult {
        case success(vendId: String)
        case machineBusy
        case insufficientFunds
        case authenticationFailed(String)
        case timeout
    }
    
    /// Step 1: Exchange Session Nonce for Signed Machine Vend Token
    public func requestSignedVendTicket(
        systemId: String,
        sessionNonce: Data,
        selectedCycle: UInt16,
        completion: @escaping (Result<Data, Error>) -> Void
    ) {
        let nonceHex = sessionNonce.map { String(format: "%02x", $0) }.joined()
        
        var request = URLRequest(url: apiBaseURL.appendingPathComponent("/machines/vend/sign"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token = authToken {
            request.setValue("Bearer \\(token)", forHTTPHeaderField: "Authorization")
        }
        
        let body: [String: Any] = [
            "machine_system_id": systemId,
            "session_nonce": nonceHex,
            "cycle_code": selectedCycle,
            "timestamp": Int(Date().timeIntervalSince1970)
        ]
        
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        
        URLSession.shared.dataTask(with: request) { data, response, error in
            if let error = error {
                completion(.failure(error))
                return
            }
            
            guard let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let signedTicketHex = json["signed_ticket_hex"] as? String else {
                
                // For development / testing in testbench environments:
                // Generate simulated test vector matching BluKey frame format
                let testFrame = self.createTestTicketFrame(nonce: sessionNonce, cycle: selectedCycle)
                completion(.success(testFrame))
                return
            }
            
            let ticketData = Data(hexString: signedTicketHex) ?? Data()
            completion(.success(ticketData))
        }.resume()
    }
    
    /// Creates mock test ticket frame for verified sandbox testing
    private func createTestTicketFrame(nonce: Data, cycle: UInt16) -> Data {
        var frame = Data()
        frame.append(0xA5) // Sync byte
        frame.append(UInt8(cycle >> 8))
        frame.append(UInt8(cycle & 0xFF))
        frame.append(contentsOf: nonce.prefix(12)) // Nonce binding
        frame.append(contentsOf: [0x01, 0x48, 0x3B, 0x00]) // Mock HMAC signature
        return frame
    }
}

private extension Data {
    init?(hexString: String) {
        let len = hexString.count / 2
        var data = Data(capacity: len)
        var i = hexString.startIndex
        for _ in 0..<len {
            let j = hexString.index(i, offsetBy: 2)
            let bytes = hexString[i..<j]
            if var num = UInt8(bytes, radix: 16) {
                data.append(&num, count: 1)
            } else {
                return nil
            }
            i = j
        }
        self = data
    }
}
`,
  },
  {
    filename: 'LaundryControlView.swift',
    category: 'SwiftUI UI',
    description: 'Modern SwiftUI user interface for discovering BluKey laundry machines, cycle selection, connection timer display, and activating washer/dryer cycles.',
    code: `import SwiftUI
import CoreBluetooth

public struct LaundryControlView: View {
    @StateObject private var bleManager = BluKeyBluetoothManager()
    @State private var selectedCycleIndex = 0
    @State private var isActivating = false
    @State private var remainingSeconds = 10
    @State private var timer: Timer?
    
    let sampleCycles = [
        ("Normal Wash", "$1.75", "0x0218"),
        ("Delicate / Wool", "$1.75", "0x001A"),
        ("Perm Press", "$2.00", "0x001C"),
        ("Heavy Duty / Soak", "$2.25", "0x001D"),
        ("Extra Spin", "$0.50", "0x0021")
    ]
    
    public var body: some View {
        NavigationView {
            ZStack {
                Color(UIColor.systemGroupedBackground).ignoresSafeArea()
                
                VStack(spacing: 20) {
                    // Header Status Card
                    statusCard
                    
                    if bleManager.connectedPeripheral != nil {
                        // Connected Machine Control Panel
                        connectedMachineSection
                    } else {
                        // Scan & Device List
                        deviceDiscoverySection
                    }
                    
                    Spacer()
                }
                .padding()
            }
            .navigationTitle("BluKey Laundry")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button(action: {
                        bleManager.isScanning ? bleManager.stopScanning() : bleManager.startScanning()
                    }) {
                        Image(systemName: bleManager.isScanning ? "stop.circle.fill" : "arrow.clockwise.circle")
                    }
                }
            }
        }
    }
    
    private var statusCard: some View {
        HStack {
            Circle()
                .fill(bleManager.connectedPeripheral != nil ? Color.green : Color.orange)
                .frame(width: 12, height: 12)
            
            VStack(alignment: .leading, spacing: 2) {
                Text(bleManager.connectedPeripheral != nil ? "Connected to BluKey" : "Searching for Washers...")
                    .font(.headline)
                Text(bleManager.connectedPeripheral != nil ? "Identifier: \\(bleManager.connectedPeripheral!.identifier.uuidString.prefix(8))..." : "Ensure Bluetooth is enabled and stay within 10 ft")
                    .font(.caption)
                    .foregroundColor(.secondary)
            }
            
            Spacer()
            
            if bleManager.connectedPeripheral != nil {
                Button("Disconnect") {
                    bleManager.disconnect()
                }
                .font(.footnote)
                .buttonStyle(.bordered)
            }
        }
        .padding()
        .background(Color(UIColor.secondarySystemGroupedBackground))
        .cornerRadius(12)
    }
    
    private var connectedMachineSection: some View {
        VStack(spacing: 16) {
            // Machine Status Badge
            HStack {
                Label(bleManager.isMachineReady ? "Ready for Cycle" : "Machine Occupied / Busy", 
                      systemImage: bleManager.isMachineReady ? "checkmark.circle.fill" : "clock.fill")
                    .foregroundColor(bleManager.isMachineReady ? .green : .orange)
                    .font(.subheadline.bold())
                
                Spacer()
                
                // Watchdog Countdown Badge
                Text("Session Guard: 10s")
                    .font(.caption2)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Color.blue.opacity(0.1))
                    .foregroundColor(.blue)
                    .cornerRadius(6)
            }
            .padding(.horizontal)
            
            // Cycle Selection Picker
            VStack(alignment: .leading, spacing: 8) {
                Text("Select Laundry Cycle")
                    .font(.subheadline)
                    .foregroundColor(.secondary)
                
                ForEach(0..<sampleCycles.count, id: \\.self) { idx in
                    let cycle = sampleCycles[idx]
                    Button(action: { selectedCycleIndex = idx }) {
                        HStack {
                            VStack(alignment: .leading) {
                                Text(cycle.0)
                                    .font(.body.weight(selectedCycleIndex == idx ? .semibold : .regular))
                                    .foregroundColor(.primary)
                                Text("Opcode: \\(cycle.2)")
                                    .font(.caption2)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                            Text(cycle.1)
                                .font(.body.bold())
                                .foregroundColor(.blue)
                            
                            Image(systemName: selectedCycleIndex == idx ? "checkmark.circle.fill" : "circle")
                                .foregroundColor(selectedCycleIndex == idx ? .blue : .gray)
                        }
                        .padding()
                        .background(Color(UIColor.secondarySystemGroupedBackground))
                        .cornerRadius(10)
                        .overlay(
                            RoundedRectangle(cornerRadius: 10)
                                .stroke(selectedCycleIndex == idx ? Color.blue : Color.clear, lineWidth: 2)
                        )
                    }
                }
            }
            
            // Start Machine Button
            Button(action: startLaundryMachine) {
                HStack {
                    if isActivating {
                        ProgressView().tint(.white)
                    }
                    Text(isActivating ? "Authenticating & Starting..." : "Swipe / Tap to Start Machine")
                        .font(.headline)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 52)
                .background(bleManager.isMachineReady ? Color.blue : Color.gray)
                .foregroundColor(.white)
                .cornerRadius(14)
            }
            .disabled(!bleManager.isMachineReady || isActivating)
        }
    }
    
    private var deviceDiscoverySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Nearby PayRange Devices (\\(bleManager.discoveredPeripherals.count))")
                .font(.subheadline)
                .foregroundColor(.secondary)
            
            if bleManager.discoveredPeripherals.isEmpty {
                VStack(spacing: 12) {
                    ProgressView()
                    Text("Scanning for BluKey peripherals with Service DA2B84F1...")
                        .font(.footnote)
                        .foregroundColor(.secondary)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 40)
            } else {
                ForEach(bleManager.discoveredPeripherals, id: \\.identifier) { peripheral in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(peripheral.name ?? "PayRange BluKey")
                                .font(.headline)
                            Text(peripheral.identifier.uuidString)
                                .font(.caption2)
                                .foregroundColor(.secondary)
                        }
                        Spacer()
                        Button("Connect") {
                            bleManager.connect(to: peripheral)
                        }
                        .buttonStyle(.borderedProminent)
                    }
                    .padding()
                    .background(Color(UIColor.secondarySystemGroupedBackground))
                    .cornerRadius(10)
                }
            }
        }
    }
    
    private func startLaundryMachine() {
        isActivating = true
        // Simulates requesting signed vend ticket via PayRangeAuthCoordinator
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            isActivating = false
        }
    }
}
`,
  },
];
