// Lita Bridge: watches a Wendougee Lita over Bluetooth and drops each shot, and the machine's four profiles, as JSON files
// for the Coffee plugin to pick up. It only reads (Modbus 0x03): it never presses a coil or writes a register.
//
// The protocol is LitaLite's (github.com/dallonby/LitaLite, PROTOCOL.md): Modbus RTU over BLE, service …1910, the Modbus
// characteristic …2b10, live telemetry at holding registers 1404–1425, profiles at 2048/2560/3048/3560.
//
// It never holds the machine: the official app may want it. Every POLL seconds it connects, reads the live block and lets
// go, unless a shot is running; then it stays and samples until the shot is over. A shot it couldn't watch (the app had the
// machine) is still logged afterwards from the shot time and volume the machine keeps until its next shot.
//
//   Lita Bridge            watch, forever (the login agent runs this)
//   Lita Bridge --scan     list the Bluetooth devices it sees for ten seconds
//   Lita Bridge --once     connect, print the live block and the profiles, and quit
import CoreBluetooth
import Foundation

let SERVICE = CBUUID(string: "00010203-0405-0607-0809-0A0B0C0D1910")
let MODBUS = CBUUID(string: "00010203-0405-0607-0809-0A0B0C0D2B10")
let NAME_PREFIX = "WDG_Data"
/** Seconds between looks while idle. */
let POLL = 10.0
/** Seconds between samples during a shot. */
let SAMPLE = 0.3
/** A shot starts when the pressure passes this (bar × 10), and ends when it is 0 and the volume has stood this long. */
let PRESSURE_START = 5
let SETTLED = 12.0
/** Profiles are read again after this many seconds. */
let PROFILES_EVERY = 3600.0
let LIVE_BASE = 1404
let LIVE_COUNT = 22
let KEYS = [2048, 2560, 3048, 3560]
/**
 * A slot is read in two halves of this many registers: the header, a gap and up to ten stages of nine (PROTOCOL.md). A
 * reply has to fit one notification; on this Mac 64 registers did and 89 didn't, so each half stays well under.
 */
let HALF = 50

let home = FileManager.default.homeDirectoryForCurrentUser
let folder = home.appendingPathComponent("Library/Application Support/Coffee Lita Bridge")
let shots = folder.appendingPathComponent("shots")
let stateFile = folder.appendingPathComponent("state.json")

func say(_ text: String) {
	let stamp = ISO8601DateFormatter().string(from: Date())
	print("\(stamp) \(text)")
	fflush(stdout)
}

func crc16(_ bytes: [UInt8]) -> UInt16 {
	var crc: UInt16 = 0xFFFF
	for byte in bytes {
		crc ^= UInt16(byte)
		for _ in 0..<8 { crc = (crc & 1) != 0 ? (crc >> 1) ^ 0xA001 : crc >> 1 }
	}
	return crc
}

func readFrame(_ address: Int, _ count: Int) -> Data {
	var frame: [UInt8] = [1, 3, UInt8(address >> 8), UInt8(address & 0xFF), UInt8(count >> 8), UInt8(count & 0xFF)]
	let crc = crc16(frame)
	frame += [UInt8(crc & 0xFF), UInt8(crc >> 8)]
	return Data(frame)
}

func writeJSON(_ value: Any, to url: URL) {
	try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
	guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys]) else { return }
	let temp = url.appendingPathExtension("part")
	try? data.write(to: temp)
	_ = try? FileManager.default.replaceItemAt(url, withItemAt: temp)
	if !FileManager.default.fileExists(atPath: url.path) { try? FileManager.default.moveItem(at: temp, to: url) }
}

/** What the live block says. */
struct Live {
	let regs: [Int]
	func at(_ register: Int) -> Int { regs[register - LIVE_BASE] }
	var elapsed: Double { Double(at(1405)) / 10 }
	var pressure: Int { at(1410) }
	var volume: Int { at(1411) }
	var shotSeconds: Int { at(1417) }
	var flow: Int { at(1422) }
	var brewTemp: Double { Double(at(1409)) / 10 }
}

final class Bridge: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
	enum Mode { case scan, once, watch }
	let mode: Mode
	var central: CBCentralManager!
	var peripheral: CBPeripheral?
	var channel: CBCharacteristic?
	var busy = false
	/** The reply being gathered, and what to do with its registers. */
	var buffer = [UInt8]()
	var waiting: (([Int]?) -> Void)?
	var timeout: Timer?
	/** The shot being recorded. */
	var points = [[Double]]()
	var started: Date?
	var lastVolume = -1
	var volumeSince = Date()
	var peak = 0
	var startTemp = 0.0
	var profilesAt = Date.distantPast
	var seen = [String: Int]()

	init(mode: Mode) {
		self.mode = mode
		super.init()
		central = CBCentralManager(delegate: self, queue: nil)
	}

	// MARK: Bluetooth

	func centralManagerDidUpdateState(_ central: CBCentralManager) {
		guard central.state == .poweredOn else {
			say("bluetooth: \(central.state.rawValue) (5 = on; 3 = not allowed: System Settings › Privacy › Bluetooth)")
			return
		}
		if mode == .scan {
			central.scanForPeripherals(withServices: nil)
			Timer.scheduledTimer(withTimeInterval: 10, repeats: false) { _ in exit(0) }
			return
		}
		look()
		if mode == .watch { Timer.scheduledTimer(withTimeInterval: POLL, repeats: true) { [weak self] _ in self?.look() } }
	}

	/** Connects, unless it is at it already. */
	func look() {
		guard !busy, central.state == .poweredOn else { return }
		busy = true
		if let known = peripheral { return central.connect(known) }
		central.scanForPeripherals(withServices: nil)
		Timer.scheduledTimer(withTimeInterval: 8, repeats: false) { [weak self] _ in
			guard let self, self.peripheral == nil else { return }
			self.central.stopScan()
			self.busy = false
			if self.mode == .once {
				say("no Lita found")
				exit(1)
			}
		}
	}

	func centralManager(_ central: CBCentralManager, didDiscover found: CBPeripheral, advertisementData: [String: Any], rssi: NSNumber) {
		let name = found.name ?? (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? ""
		if mode == .scan {
			if !name.isEmpty { say("\(name) \(found.identifier) rssi \(rssi)") }
			return
		}
		guard name.hasPrefix(NAME_PREFIX), peripheral == nil else { return }
		say("found \(name)")
		central.stopScan()
		peripheral = found
		found.delegate = self
		central.connect(found)
	}

	func centralManager(_ central: CBCentralManager, didConnect connected: CBPeripheral) {
		connected.discoverServices([SERVICE])
	}

	func centralManager(_ central: CBCentralManager, didFailToConnect failed: CBPeripheral, error: Error?) {
		busy = false
	}

	func centralManager(_ central: CBCentralManager, didDisconnectPeripheral gone: CBPeripheral, error: Error?) {
		channel = nil
		busy = false
		// A shot cut off by a lost connection is written as far as it got.
		if started != nil { finishShot(nil) }
	}

	func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
		guard let service = peripheral.services?.first(where: { $0.uuid == SERVICE }) else { return letGo() }
		peripheral.discoverCharacteristics([MODBUS], for: service)
	}

	func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
		guard let modbus = service.characteristics?.first(where: { $0.uuid == MODBUS }) else { return letGo() }
		channel = modbus
		peripheral.setNotifyValue(true, for: modbus)
	}

	func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
		guard characteristic.uuid == MODBUS, characteristic.isNotifying else { return letGo() }
		session()
	}

	func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
		guard characteristic.uuid == MODBUS, let value = characteristic.value else { return }
		buffer += [UInt8](value)
		guard buffer.count >= 3, buffer[0] == 1, buffer[1] == 3 else {
			if buffer.count >= 3 { buffer.removeAll() }
			return
		}
		let length = 3 + Int(buffer[2]) + 2
		guard buffer.count >= length else { return }
		let frame = Array(buffer[0..<length])
		buffer.removeAll()
		let crc = crc16(Array(frame[0..<(length - 2)]))
		let good = UInt8(crc & 0xFF) == frame[length - 2] && UInt8(crc >> 8) == frame[length - 1]
		var regs = [Int]()
		if good { for i in stride(from: 3, to: length - 2, by: 2) { regs.append(Int(frame[i]) << 8 | Int(frame[i + 1])) } }
		let done = waiting
		waiting = nil
		timeout?.invalidate()
		done?(good ? regs : nil)
	}

	/** Reads `count` holding registers from `address`. */
	func read(_ address: Int, _ count: Int, _ then: @escaping ([Int]?) -> Void) {
		guard let peripheral, let channel else { return then(nil) }
		buffer.removeAll()
		waiting = then
		peripheral.writeValue(readFrame(address, count), for: channel, type: .withoutResponse)
		timeout = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in
			guard let self, let waiting = self.waiting else { return }
			self.waiting = nil
			waiting(nil)
		}
	}

	func letGo() {
		if let peripheral { central.cancelPeripheralConnection(peripheral) }
		busy = false
		if mode == .once { exit(0) }
	}

	// MARK: Shots

	/** One look: a shot running is followed to its end; otherwise the last shot is checked and the machine let go. */
	func session() {
		read(LIVE_BASE, LIVE_COUNT) { [weak self] regs in
			guard let self else { return }
			guard let regs, regs.count == LIVE_COUNT else { return self.letGo() }
			let live = Live(regs: regs)
			if self.mode == .once {
				say("live: time \(live.elapsed) s, pressure \(Double(live.pressure) / 10) bar, volume \(live.volume) ml, shot \(live.shotSeconds) s, brew boiler \(live.brewTemp) °C")
				return self.dump { self.readProfiles { self.letGo() } }
			}
			if live.pressure >= PRESSURE_START { return self.follow(live) }
			self.checkLast(live)
			if Date().timeIntervalSince(self.profilesAt) > PROFILES_EVERY {
				self.readProfiles { self.letGo() }
			} else {
				self.letGo()
			}
		}
	}

	/** Samples a running shot until the pressure has been 0 and the volume still for SETTLED seconds. */
	func follow(_ live: Live) {
		if started == nil {
			started = Date().addingTimeInterval(-live.elapsed)
			points = []
			peak = 0
			startTemp = live.brewTemp
			lastVolume = live.volume
			volumeSince = Date()
			say("shot running")
		}
		points.append([live.elapsed, Double(live.pressure) / 10, Double(live.flow), Double(live.volume)])
		peak = max(peak, live.pressure)
		if live.volume != lastVolume {
			lastVolume = live.volume
			volumeSince = Date()
		}
		if live.pressure == 0 && Date().timeIntervalSince(volumeSince) >= SETTLED { return finishShot(live) }
		Timer.scheduledTimer(withTimeInterval: SAMPLE, repeats: false) { [weak self] _ in
			self?.read(LIVE_BASE, LIVE_COUNT) { regs in
				guard let self else { return }
				guard let regs, regs.count == LIVE_COUNT else { return self.finishShot(nil) }
				self.follow(Live(regs: regs))
			}
		}
	}

	func finishShot(_ live: Live?) {
		guard let started else { return }
		let seconds = max(points.last?[0] ?? 0, Double(live?.shotSeconds ?? 0))
		let volume = live?.volume ?? Int(points.last?[3] ?? 0)
		let shot: [String: Any] = [
			"at": ISO8601DateFormatter().string(from: started),
			"source": "live",
			"seconds": seconds,
			"volume": volume,
			"peakPressure": Double(peak) / 10,
			"brewTemp": startTemp,
			"points": points,
		]
		writeJSON(shot, to: shots.appendingPathComponent("\(Int(started.timeIntervalSince1970)).json"))
		say("shot written: \(seconds) s, \(volume) ml")
		if let live { remember(live) }
		self.started = nil
		points = []
		letGo()
	}

	/** The machine keeps its last shot's time and volume: a new pair is a shot nobody watched. */
	func checkLast(_ live: Live) {
		let known = seen["shot"]
		let mark = live.shotSeconds * 10000 + live.volume
		defer { remember(live) }
		guard let known, known != mark, live.shotSeconds > 0 else { return }
		let shot: [String: Any] = [
			"at": ISO8601DateFormatter().string(from: Date()),
			"source": "after",
			"seconds": max(Double(live.shotSeconds), live.elapsed),
			"volume": live.volume,
			"brewTemp": live.brewTemp,
		]
		writeJSON(shot, to: shots.appendingPathComponent("\(Int(Date().timeIntervalSince1970)).json"))
		say("shot found afterwards: \(live.shotSeconds) s, \(live.volume) ml")
	}

	func remember(_ live: Live) {
		seen["shot"] = live.shotSeconds * 10000 + live.volume
		writeJSON(seen, to: stateFile)
	}

	// MARK: Profiles

	/** `--once` also prints each slot's first registers and the key registers, raw, to see what a slot holds. */
	func dump(_ then: @escaping () -> Void) {
		let places = KEYS.map { ($0, 24) } + [(79, 10), (87, 1), (350, 24), (1500, 24)]
		func next(_ index: Int) {
			guard index < places.count else { return then() }
			let (address, count) = places[index]
			read(address, count) { regs in
				say("raw \(address): \(regs.map { $0.map(String.init).joined(separator: " ") } ?? "no answer")")
				next(index + 1)
			}
		}
		next(0)
	}

	/** Reads the four profile slots and the active mode into profiles.json. */
	func readProfiles(_ then: @escaping () -> Void) {
		var keys = [[String: Any]]()
		var answered = 0
		func next(_ index: Int) {
			guard index < KEYS.count else {
				// Nothing answered: keep the profiles known rather than write none.
				guard answered > 0 else {
					say("profiles: no answer; again in five minutes")
					self.profilesAt = Date().addingTimeInterval(300 - PROFILES_EVERY)
					return then()
				}
				read(87, 1) { mode in
					writeJSON(["at": ISO8601DateFormatter().string(from: Date()), "mode": mode?.first ?? -1, "keys": keys],
						to: folder.appendingPathComponent("profiles.json"))
					self.profilesAt = Date()
					say("profiles read: \(keys.count)")
					then()
				}
				return
			}
			read(KEYS[index], HALF) { first in
				self.read(KEYS[index] + HALF, HALF) { second in
					if let first, let second {
						answered += 1
						if let key = decode(index + 1, first + second) { keys.append(key) }
					}
					next(index + 1)
				}
			}
		}
		next(0)
	}
}

/** A profile slot: its 7-register header, then its stages (PROTOCOL.md, "Per-quick-key craft data"). */
func decode(_ key: Int, _ r: [Int]) -> [String: Any]? {
	guard r.count >= 16, r[0..<7].contains(where: { $0 != 0 }) else { return nil }
	let weightMode = r[0] == 0
	let multi = r[2] == 1
	var stages = [[String: Any]]()
	if multi {
		var at = 8
		for _ in 0..<10 {
			guard at + 6 <= r.count else { break }
			let s = Array(r[at..<(at + 6)])
			stages.append(["seconds": s[0], "pressure": Double(s[1]) / 10, "flow": Double(s[2]) / 10, "wait": s[3], "byFlow": s[5] == 1])
			if s[4] == 1 { break }
			at += 9
		}
	} else {
		stages.append(["seconds": 0, "pressure": 0.0, "flow": Double(r[10]) / 10, "wait": 0, "byFlow": true])
	}
	return [
		"key": key,
		"weightMode": weightMode,
		"variablePressure": r[1] == 1,
		"totalFlow": r[4],
		"totalWeight": r[5],
		"stages": stages,
	]
}

let args = CommandLine.arguments
let bridge = Bridge(mode: args.contains("--scan") ? .scan : args.contains("--once") ? .once : .watch)
_ = bridge
RunLoop.main.run()
