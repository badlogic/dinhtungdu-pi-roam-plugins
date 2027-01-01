// Lita Bridge: the Coffee plugin's link to a Wendougee Lita over Bluetooth. It drops each shot and the machine's profiles
// as JSON for Coffee to pick up, streams a running shot live, and carries out what Coffee asks: start or stop a shot, write
// a profile to a key.
//
// The protocol is LitaLite's (github.com/dallonby/LitaLite, PROTOCOL.md): Modbus RTU over BLE, service …1910, the Modbus
// characteristic …2b10, live telemetry at holding registers 1404–1425, profiles at 2048/2560/3048/3560, the brew button as
// coil 150 (a toggle: the same press starts and stops), the active mode in register 87.
//
// It holds the machine only when it must: the official app may want it. Every POLL seconds it connects, reads and lets go;
// it stays while a shot runs, while Coffee's Brew screen is open (`hold.json`), and while a command is carried out. A shot
// it couldn't watch is logged afterwards from the time and volume the machine keeps until its next shot.
//
// The folder, `~/Library/Application Support/Coffee Lita Bridge` (the same path in ../lita.ts):
//   shots/<time>.json      each shot, for Coffee to turn into a brew
//   live.json              the running shot, rewritten each sample; `active: false` when none runs
//   status.json            when it last reached the machine, and its boilers
//   scale.json             the scale on its own, Lita or not: { at, name, weight } ("" and -1 when none weighs)
//   profiles.json          the four profile slots
//   hold.json              { until }: stay connected until then (Coffee's Brew screen is open)
//   commands/<id>.json     { id, at, kind: start | stop | write, key?, profile? } from Coffee; older than 15 s is dropped
//   results/<id>.json      { ok, message } for each command
//   backups/               each slot as it was before a write
//
//   Lita Bridge            watch, forever (the login agent runs this)
//   Lita Bridge --scan     list the Bluetooth devices it sees for ten seconds
//   Lita Bridge --once     connect, print the live block, the slots raw and the profiles, and quit
//   Lita Bridge --scale    connect to the Acaia scale and print its weight for twenty seconds
import CoreBluetooth
import Foundation

let SERVICE = CBUUID(string: "00010203-0405-0607-0809-0A0B0C0D1910")
let MODBUS = CBUUID(string: "00010203-0405-0607-0809-0A0B0C0D2B10")
let NAME_PREFIX = "WDG_Data"
/** Seconds between looks while idle. */
let POLL = 10.0
/**
 * Seconds from one live read to the next during a shot or while held, counted from the last read's sending, not its answer:
 * waiting a whole period after each answer made the samples 0.4–0.5 s apart. A machine slower than this is read back to back.
 */
let SAMPLE = 0.15
/** A shot starts when the pressure passes this (bar × 10), and ends when it is 0 and the volume has stood this long. */
let PRESSURE_START = 5
let SETTLED = 12.0
/** Shorter than this, or less water, is a flush or a start let go at once, not a shot. */
let SHORTEST = 5
/** Profiles are read again after this many seconds. */
let PROFILES_EVERY = 3600.0
/** A command older than this is dropped, never carried out late. */
let COMMAND_AGE = 15.0
let LIVE_BASE = 1404
let LIVE_COUNT = 22
let KEYS = [2048, 2560, 3048, 3560]
/**
 * Slot 1 (2048) is the working profile: what a shot started from an app runs. Slot 2 (2560) is the profile bound to the
 * machine's own button. Each has its mode register, 87 and 88; a bound profile also sets register 30. From GeeFlow
 * (github.com/drobekk/GeeFlow, WendougeeRegisters.kt, WendougeeStageProfileEncoder.kt), which drives Litas in the field;
 * LitaLite called all four "keys". Started with the working slot empty, the Lita ran a 3-second default.
 */
let WORKING = 1
let BUTTON = 2
let BIND_REGISTER = 30
let BUTTON_MODE_REGISTER = 88
/** The mode a stage profile is written with, whether it stops by weight or volume (GeeFlow's NATIVE_STAGE_MODE). */
let STAGE_MODE = 2
let BREW_COIL = 150
let MODE_REGISTER = 87
/**
 * A slot is read in two halves of this many registers: the header, a gap and up to ten stages of nine (PROTOCOL.md). A
 * reply has to fit one notification; on this Mac 64 registers did and 89 didn't, so each half stays well under.
 */
let HALF = 50

let home = FileManager.default.homeDirectoryForCurrentUser
let folder = home.appendingPathComponent("Library/Application Support/Coffee Lita Bridge")
let shots = folder.appendingPathComponent("shots")
let commands = folder.appendingPathComponent("commands")
let results = folder.appendingPathComponent("results")
let backups = folder.appendingPathComponent("backups")
let stateFile = folder.appendingPathComponent("state.json")
let liveFile = folder.appendingPathComponent("live.json")
let statusFile = folder.appendingPathComponent("status.json")
let holdFile = folder.appendingPathComponent("hold.json")
let scaleFile = folder.appendingPathComponent("scale.json")

let stamp = ISO8601DateFormatter()
/** LITA_DEBUG=1 logs every frame sent and every notification received. */
let DEBUG = ProcessInfo.processInfo.environment["LITA_DEBUG"] == "1"
func say(_ text: String) {
	print("\(stamp.string(from: Date())) \(text)")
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

func framed(_ body: [UInt8]) -> Data {
	let crc = crc16(body)
	return Data(body + [UInt8(crc & 0xFF), UInt8(crc >> 8)])
}

func hi(_ value: Int) -> UInt8 { UInt8((value >> 8) & 0xFF) }
func lo(_ value: Int) -> UInt8 { UInt8(value & 0xFF) }

func readFrame(_ address: Int, _ count: Int) -> Data { framed([1, 3, hi(address), lo(address), hi(count), lo(count)]) }
func coilFrame(_ address: Int, _ on: Bool) -> Data { framed([1, 5, hi(address), lo(address), on ? 0xFF : 0, 0]) }
func registerFrame(_ address: Int, _ value: Int) -> Data { framed([1, 6, hi(address), lo(address), hi(value), lo(value)]) }
func registersFrame(_ address: Int, _ values: [Int]) -> Data {
	framed([1, 0x10, hi(address), lo(address), hi(values.count), lo(values.count), UInt8(values.count * 2)]
		+ values.flatMap { [hi($0), lo($0)] })
}

func writeJSON(_ value: Any, to url: URL) {
	try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
	guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]) else { return }
	let temp = url.appendingPathExtension("part")
	try? data.write(to: temp)
	if FileManager.default.fileExists(atPath: url.path) {
		_ = try? FileManager.default.replaceItemAt(url, withItemAt: temp)
	} else {
		try? FileManager.default.moveItem(at: temp, to: url)
	}
}

func readJSON(_ url: URL) -> [String: Any]? {
	guard let data = try? Data(contentsOf: url) else { return nil }
	return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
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
	var steamTemp: Double { Double(at(1408)) / 10 }
	/** Water moving or pressure up: a flow preinfusion runs at next to no pressure. */
	var pumping: Bool { pressure >= PRESSURE_START || flow > 0 }
}

/** A command from Coffee. */
struct Command {
	let id: String
	let kind: String
	let key: Int
	let profile: [String: Any]
	let file: URL
}

final class Bridge: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
	enum Mode { case scan, once, watch }
	let mode: Mode
	var central: CBCentralManager!
	var peripheral: CBPeripheral?
	var channel: CBCharacteristic?
	var busy = false
	/** A session runs: reads and writes one at a time. */
	var working = false
	/** The reply being gathered, and what to do with its frame. */
	var buffer = [UInt8]()
	var waiting: (([UInt8]?) -> Void)?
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
	var queue = [Command]()
	/** Every command taken in this run: one is never carried out twice, also while its file still lies there. */
	var taken = Set<String>()
	/** Stay connected until then: a command asked for it. */
	var holdUntil = Date.distantPast
	/** The shot clock at the last look: a clock that moved is a shot running, even at no pressure. */
	var lastElapsed = -1.0
	/** When the last live read was sent: the next one is SAMPLE after it. */
	var liveSentAt = Date.distantPast

	/** Runs `then` SAMPLE after the last live read was sent, at once when that has passed. */
	func nextSample(_ then: @escaping () -> Void) {
		let wait = max(0, SAMPLE - Date().timeIntervalSince(liveSentAt))
		if wait == 0 { return then() }
		Timer.scheduledTimer(withTimeInterval: wait, repeats: false) { _ in then() }
	}

	/** Reads the live block, noting when it was sent. */
	func readLive(_ then: @escaping ([Int]?) -> Void) {
		liveSentAt = Date()
		read(LIVE_BASE, LIVE_COUNT, then)
	}
	/** The scale, held while a Brew screen is open or a shot runs, and half a minute after. */
	let scale = Scale()
	var scaleUntil = Date.distantPast
	/** The scale was tared for a start Coffee asked for. */
	var taredForStart = false

	init(mode: Mode) {
		self.mode = mode
		super.init()
		seen = (readJSON(stateFile) as? [String: Int]) ?? [:]
		central = CBCentralManager(delegate: self, queue: nil)
		scale.onWeight = { [weak self] in self?.reportScale(soon: true) }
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
		guard mode == .watch else { return }
		writeJSON(["active": false], to: liveFile)
		Timer.scheduledTimer(withTimeInterval: POLL, repeats: true) { [weak self] _ in self?.look() }
		// Commands are looked for often; one that arrives while idle connects at once. So does an open Brew screen.
		Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
			guard let self else { return }
			self.takeCommands()
			if !self.queue.isEmpty || self.held() { self.look() }
			if self.held() || self.started != nil { self.scaleUntil = Date().addingTimeInterval(30) }
			self.scale.want(Date() < self.scaleUntil)
			self.reportScale()
		}
	}

	/**
	 * The scale's weight for Coffee as it comes, at most every 80 ms, and once when it stops: it needs no Lita. Written the
	 * moment it changes, as the display shows it; every half second as well, so a still weight keeps being fresh.
	 */
	var scaleReported = false
	var scaleWrittenAt = Date.distantPast
	func reportScale(soon: Bool = false) {
		if soon && Date().timeIntervalSince(scaleWrittenAt) < 0.08 { return }
		scaleWrittenAt = Date()
		if scale.weighing {
			writeJSON(["at": Date().timeIntervalSince1970 * 1000, "name": scale.name,
				"weight": (scale.weight * 10).rounded() / 10], to: scaleFile)
			scaleReported = true
		} else if scaleReported {
			writeJSON(["at": Date().timeIntervalSince1970 * 1000, "name": "", "weight": -1], to: scaleFile)
			scaleReported = false
		}
	}

	/** Whether something wants the machine held: Coffee's open Brew screen, or a command. */
	func held() -> Bool {
		if Date() < holdUntil { return true }
		guard let until = readJSON(holdFile)?["until"] as? Double else { return false }
		return Date().timeIntervalSince1970 * 1000 < until
	}

	/** Connects, unless it is at it already. A connection not made in ten seconds is given up: CoreBluetooth never gives up
	 * by itself, and a pending one kept Lita Bridge from the machine for hours. */
	func look() {
		guard !busy, central.state == .poweredOn else { return }
		busy = true
		if let known = peripheral {
			central.connect(known)
			Timer.scheduledTimer(withTimeInterval: 10, repeats: false) { [weak self] _ in
				guard let self, known.state != .connected, self.channel == nil else { return }
				self.central.cancelPeripheralConnection(known)
				self.busy = false
				self.working = false
				say("no connection in ten seconds; again at the next look")
			}
			return
		}
		central.scanForPeripherals(withServices: nil)
		Timer.scheduledTimer(withTimeInterval: 8, repeats: false) { [weak self] _ in
			guard let self, self.peripheral == nil else { return }
			self.central.stopScan()
			self.busy = false
			self.failQueue("the machine isn't in reach")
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
		failQueue("couldn't connect: the Wendougee app may have the machine")
	}

	func centralManager(_ central: CBCentralManager, didDisconnectPeripheral gone: CBPeripheral, error: Error?) {
		channel = nil
		busy = false
		working = false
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

	/** Gathers a reply: a read's length is in its third byte; a write's echo is 8 bytes, an error 5. */
	func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
		guard characteristic.uuid == MODBUS, let value = characteristic.value else { return }
		if DEBUG { say("got \(value.map { String(format: "%02x", $0) }.joined(separator: " "))") }
		buffer += [UInt8](value)
		guard buffer.count >= 3, buffer[0] == 1 else {
			if buffer.count >= 3 { buffer.removeAll() }
			return
		}
		let function = buffer[1]
		let length = function & 0x80 != 0 ? 5 : function == 3 ? 3 + Int(buffer[2]) + 2 : 8
		guard buffer.count >= length else { return }
		let frame = Array(buffer[0..<length])
		buffer.removeAll()
		let crc = crc16(Array(frame[0..<(length - 2)]))
		let good = UInt8(crc & 0xFF) == frame[length - 2] && UInt8(crc >> 8) == frame[length - 1] && function & 0x80 == 0
		let done = waiting
		waiting = nil
		timeout?.invalidate()
		done?(good ? frame : nil)
	}

	/**
	 * Sends one frame and waits for its reply (nil: none, or an error). A write's reply can take a few seconds while the
	 * machine saves it, so writes wait longer than reads.
	 */
	func send(_ frame: Data, _ then: @escaping ([UInt8]?) -> Void) {
		let patience = frame[1] == 3 ? 2.0 : 3.0
		guard let peripheral, let channel else { return then(nil) }
		// macOS drops a write without response, silently, when its queue isn't ready: wait until it is.
		guard peripheral.canSendWriteWithoutResponse else {
			Timer.scheduledTimer(withTimeInterval: 0.05, repeats: false) { _ in self.send(frame, then) }
			return
		}
		buffer.removeAll()
		waiting = then
		if DEBUG { say("sent \(frame.map { String(format: "%02x", $0) }.joined(separator: " "))") }
		peripheral.writeValue(frame, for: channel, type: .withoutResponse)
		timeout = Timer.scheduledTimer(withTimeInterval: patience, repeats: false) { [weak self] _ in
			guard let self, let waiting = self.waiting else { return }
			self.waiting = nil
			waiting(nil)
		}
	}

	/** Reads `count` holding registers from `address`. */
	func read(_ address: Int, _ count: Int, _ then: @escaping ([Int]?) -> Void) {
		send(readFrame(address, count)) { frame in
			guard let frame, frame[1] == 3 else { return then(nil) }
			var regs = [Int]()
			for i in stride(from: 3, to: frame.count - 2, by: 2) { regs.append(Int(frame[i]) << 8 | Int(frame[i + 1])) }
			then(regs.count == count ? regs : nil)
		}
	}

	func letGo() {
		if let peripheral { central.cancelPeripheralConnection(peripheral) }
		busy = false
		working = false
		if mode == .once { exit(0) }
	}

	// MARK: Sessions

	/** One turn while connected: commands first, then the live block; a shot is followed; held, it looks again soon. */
	func session() {
		working = true
		if let command = queue.first {
			queue.removeFirst()
			return carry(command) { self.session() }
		}
		readLive { [weak self] regs in
			guard let self else { return }
			guard let regs else { return self.letGo() }
			let live = Live(regs: regs)
			let moving = self.lastElapsed >= 0 && live.elapsed > 0 && live.elapsed != self.lastElapsed
			self.lastElapsed = live.elapsed
			self.status(live)
			if self.mode == .once && args.contains("--bench") {
				// --once --bench: forty live reads back to back, timed, to know how fast the machine answers.
				let t0 = Date()
				func again(_ n: Int) {
					guard n > 0 else {
						say(String(format: "40 reads in %.2f s: %.0f ms each", Date().timeIntervalSince(t0), Date().timeIntervalSince(t0) * 25))
						return self.letGo()
					}
					self.read(LIVE_BASE, LIVE_COUNT) { _ in again(n - 1) }
				}
				return again(40)
			}
			if self.mode == .once {
				say("live: time \(live.elapsed) s, pressure \(Double(live.pressure) / 10) bar, volume \(live.volume) ml, shot \(live.shotSeconds) s, brew boiler \(live.brewTemp) °C")
				return self.dump { self.readProfiles { self.letGo() } }
			}
			if live.pumping || moving || self.started != nil { return self.follow(live) }
			self.checkLast(live)
			let then = {
				if self.held() || !self.queue.isEmpty {
					self.nextSample { self.session() }
				} else {
					self.letGo()
				}
			}
			if Date().timeIntervalSince(self.profilesAt) > PROFILES_EVERY { self.readProfiles(then) } else { then() }
		}
	}

	func status(_ live: Live) {
		writeJSON(["at": Date().timeIntervalSince1970 * 1000, "brewTemp": live.brewTemp, "steamTemp": live.steamTemp,
			"pressure": Double(live.pressure) / 10], to: statusFile)
	}

	/** Samples a running shot until the pressure has been 0 and the volume still for SETTLED seconds, streaming it. */
	func follow(_ live: Live) {
		if started == nil {
			started = Date().addingTimeInterval(-live.elapsed)
			points = []
			peak = 0
			startTemp = live.brewTemp
			lastVolume = live.volume
			volumeSince = Date()
			say("shot running")
			// A shot started on the machine's own button: the cup is on the scale, nothing in it yet.
			if scale.weighing && !taredForStart { scale.tare() }
			taredForStart = false
		}
		// The fifth value is grams in the cup, -1 with no scale weighing.
		points.append([live.elapsed, Double(live.pressure) / 10, Double(live.flow), Double(live.volume),
			scale.weighing ? (scale.weight * 10).rounded() / 10 : -1])
		peak = max(peak, live.pressure)
		if live.volume != lastVolume {
			lastVolume = live.volume
			volumeSince = Date()
		}
		writeJSON(["active": true, "started": (started?.timeIntervalSince1970 ?? 0) * 1000, "points": points,
			"brewTemp": startTemp], to: liveFile)
		if !live.pumping && Date().timeIntervalSince(volumeSince) >= SETTLED { return finishShot(live) }
		nextSample { [weak self] in
			guard let self else { return }
			// A stop asked for mid-shot is carried out between samples.
			if let command = self.queue.first {
				self.queue.removeFirst()
				return self.carry(command) { self.sampleAgain() }
			}
			self.sampleAgain()
		}
	}

	func sampleAgain() {
		readLive { regs in
			guard let regs else { return self.finishShot(nil) }
			let live = Live(regs: regs)
			self.lastElapsed = live.elapsed
			self.follow(live)
		}
	}

	func finishShot(_ live: Live?) {
		guard let started else { return }
		let seconds = max(points.last?[0] ?? 0, Double(live?.shotSeconds ?? 0))
		let volume = live?.volume ?? Int(points.last?[3] ?? 0)
		let name = "\(Int(started.timeIntervalSince1970)).json"
		guard seconds >= Double(SHORTEST), volume >= SHORTEST else {
			say("too short for a shot: \(seconds) s, \(volume) ml")
			writeJSON(["active": false], to: liveFile)
			if let live { remember(live) }
			self.started = nil
			points = []
			if channel != nil { session() } else { working = false }
			return
		}
		let grams = points.last.map { $0.count > 4 ? $0[4] : -1 } ?? -1
		let shot: [String: Any] = [
			"at": stamp.string(from: started),
			"source": "live",
			"weight": grams,
			"seconds": seconds,
			"volume": volume,
			"peakPressure": Double(peak) / 10,
			"brewTemp": startTemp,
			"points": points,
		]
		writeJSON(shot, to: shots.appendingPathComponent(name))
		writeJSON(["active": false, "last": name, "started": started.timeIntervalSince1970 * 1000, "points": points],
			to: liveFile)
		say("shot written: \(seconds) s, \(volume) ml")
		if let live { remember(live) }
		self.started = nil
		points = []
		if channel != nil { session() } else { working = false }
	}

	/** The machine keeps its last shot's time and volume: a new pair is a shot nobody watched. */
	func checkLast(_ live: Live) {
		let known = seen["shot"]
		let mark = live.shotSeconds * 10000 + live.volume
		defer { remember(live) }
		guard let known, known != mark, live.shotSeconds >= SHORTEST, live.volume >= SHORTEST else { return }
		let shot: [String: Any] = [
			"at": stamp.string(from: Date()),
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

	// MARK: Commands

	/** Queues the commands Coffee left; one too old is answered and dropped, never carried out late. */
	func takeCommands() {
		let files = (try? FileManager.default.contentsOfDirectory(at: commands, includingPropertiesForKeys: nil)) ?? []
		for file in files where file.pathExtension == "json" {
			guard let body = readJSON(file), let id = body["id"] as? String, let kind = body["kind"] as? String else {
				try? FileManager.default.removeItem(at: file)
				continue
			}
			if taken.contains(id) { continue }
			taken.insert(id)
			// A tare is the scale's alone: done at once, Lita or not.
			if kind == "tare" {
				let command = Command(id: id, kind: kind, key: 0, profile: [:], file: file)
				if scale.weighing {
					scale.tare()
					answer(command, true, "tared")
				} else {
					answer(command, false, "no scale weighing")
				}
				continue
			}
			let at = (body["at"] as? Double) ?? 0
			if Date().timeIntervalSince1970 * 1000 - at > COMMAND_AGE * 1000 {
				answer(Command(id: id, kind: kind, key: 0, profile: [:], file: file), false, "too old, not carried out")
				continue
			}
			queue.append(Command(id: id, kind: kind, key: (body["key"] as? Int) ?? 0,
				profile: (body["profile"] as? [String: Any]) ?? [:], file: file))
			holdUntil = Date().addingTimeInterval(30)
		}
	}

	func answer(_ command: Command, _ ok: Bool, _ message: String) {
		writeJSON(["id": command.id, "kind": command.kind, "ok": ok, "message": message,
			"at": Date().timeIntervalSince1970 * 1000], to: results.appendingPathComponent("\(command.id).json"))
		try? FileManager.default.removeItem(at: command.file)
		say("\(command.kind): \(message)")
	}

	func failQueue(_ why: String) {
		for command in queue { answer(command, false, why) }
		queue.removeAll()
	}

	/** Before a start with a profile: it is written to the working slot, as GeeFlow does. Without one, the machine runs its own. */
	func prepare(_ command: Command, _ then: @escaping (Bool, String) -> Void) {
		guard command.kind == "start" else { return then(true, "") }
		// The cup is on the scale before the pump runs: zero it now.
		let tare = {
			if self.scale.weighing {
				self.scale.tare()
				self.taredForStart = true
			}
			Timer.scheduledTimer(withTimeInterval: 0.3, repeats: false) { _ in then(true, "") }
		}
		guard !command.profile.isEmpty else { return tare() }
		store(WORKING, command.profile) { ok, message in ok ? tare() : then(false, "not started: \(message)") }
	}

	/** A profile bound to the button sets register 30 after its mode (GeeFlow, bindProfile). */
	func bind(_ binding: Bool, _ then: @escaping () -> Void) {
		guard binding else { return then() }
		send(registerFrame(BIND_REGISTER, 1)) { _ in then() }
	}

	/** Presses the brew button: on, held 100 ms, then off, as GeeFlow's pulse does. */
	func pressBrew(_ then: @escaping (Bool) -> Void) {
		send(coilFrame(BREW_COIL, true)) { on in
			Timer.scheduledTimer(withTimeInterval: 0.1, repeats: false) { _ in
				self.send(coilFrame(BREW_COIL, false)) { off in then(on != nil && off != nil) }
			}
		}
	}

	func carry(_ command: Command, _ then: @escaping () -> Void) {
		switch command.kind {
		case "start", "stop":
			// The button is a toggle: a start only when no shot runs, a stop only when one does, judged by the machine now.
			read(LIVE_BASE, LIVE_COUNT) { regs in
				guard let regs else {
					self.answer(command, false, "the machine didn't answer")
					return then()
				}
				let running = Live(regs: regs).pumping || self.started != nil
				if command.kind == "start" && running {
					self.answer(command, false, "a shot is already running")
					return then()
				}
				if command.kind == "stop" && !running {
					self.answer(command, false, "no shot is running")
					return then()
				}
				// The official app writes the profile to its key and the mode before every shot, then presses (PROTOCOL.md,
				// "Full live-confirmed sequence"); pressed alone, the Lita ran a 3-second default. So a start with a profile
				// writes it first; one without writes the mode back. A stop just presses.
				self.prepare(command) { ready, why in
					guard ready else {
						self.answer(command, false, why)
						return then()
					}
					self.pressBrew { ok in
					self.answer(command, ok, ok ? (command.kind == "start" ? "started" : "stopped") : "the machine didn't take it")
					if ok && command.kind == "start" { self.holdUntil = Date().addingTimeInterval(120) }
					then()
				} }
			}
		case "write":
			writeProfile(command, then)
		default:
			answer(command, false, "unknown command")
			then()
		}
	}

	// MARK: Profiles

	/** `--once` also prints each slot's first registers and the key registers, raw, to see what a slot holds. */
	func dump(_ then: @escaping () -> Void) {
		let places = KEYS.map { ($0, 24) } + [(0, 37), (79, 10), (MODE_REGISTER, 1), (350, 24), (387, 16), (1500, 24)]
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

	/** Reads a slot whole, in two halves. */
	func readSlot(_ key: Int, _ then: @escaping ([Int]?) -> Void) {
		read(KEYS[key - 1], HALF) { first in
			self.read(KEYS[key - 1] + HALF, HALF) { second in
				guard let first, let second else { return then(nil) }
				then(first + second)
			}
		}
	}

	/** Reads the four profile slots and the active mode into profiles.json. */
	func readProfiles(_ then: @escaping () -> Void) {
		var keys = [[String: Any]]()
		var answered = 0
		func next(_ key: Int) {
			guard key <= KEYS.count else {
				// Nothing answered: keep the profiles known rather than write none.
				guard answered > 0 else {
					say("profiles: no answer; again in five minutes")
					profilesAt = Date().addingTimeInterval(300 - PROFILES_EVERY)
					return then()
				}
				read(MODE_REGISTER, 1) { mode in
					writeJSON(["at": stamp.string(from: Date()), "mode": mode?.first ?? -1, "keys": keys],
						to: folder.appendingPathComponent("profiles.json"))
					self.profilesAt = Date()
					say("profiles read: \(keys.count)")
					then()
				}
				return
			}
			readSlot(key) { regs in
				if let regs {
					answered += 1
					if let profile = decode(key, regs) { keys.append(profile) }
				}
				next(key + 1)
			}
		}
		next(1)
	}

	/**
	 * Writes a profile to a key, as the official app does (PROTOCOL.md, "Write protocol"): the 7-register header, then each
	 * stage's 6 registers 9 apart, then the mode to register 87. The slot is backed up first, and read back after.
	 */
	func writeProfile(_ command: Command, _ then: @escaping () -> Void) {
		store(command.key, command.profile) { ok, message in
			self.answer(command, ok, message)
			then()
		}
	}

	/** Writes a profile to a key: backed up first, put back if the write fails, checked stage by stage after. */
	func store(_ key: Int, _ profile: [String: Any], _ done: @escaping (Bool, String) -> Void) {
		guard key == WORKING || key == BUTTON, let plan = encode(profile) else { return done(false, "not a profile the machine takes") }
		readSlot(key) { before in
			guard let before else { return done(false, "couldn't read the key to back it up; nothing written") }
			let backup = backups.appendingPathComponent("key\(key)-\(Int(Date().timeIntervalSince1970)).json")
			writeJSON(["key": key, "registers": before, "profile": decode(key, before) ?? [:]], to: backup)
			let base = KEYS[key - 1]
			var writes: [(Int, [Int])] = [(base, plan.header)]
			for (index, stage) in plan.stages.enumerated() { writes.append((base + 8 + index * 9, stage)) }
			self.writeAll(writes) { ok in
				guard ok else {
					// Part may be written: the key goes back as it was, from the backup.
					var restore: [(Int, [Int])] = [(base, Array(before[0..<7]))]
					for index in 0..<10 where 8 + index * 9 + 6 <= before.count {
						restore.append((base + 8 + index * 9, Array(before[(8 + index * 9)..<(8 + index * 9 + 6)])))
					}
					self.writeAll(restore) { restored in
						self.profilesAt = .distantPast
						done(false, restored
							? "the machine stopped answering; key \(key) is back as it was"
							: "the machine stopped answering and the old profile couldn't be put back; it is in \(backup.lastPathComponent)")
					}
					return
				}
				let modeRegister = key == BUTTON ? BUTTON_MODE_REGISTER : MODE_REGISTER
				self.send(registerFrame(modeRegister, plan.mode)) { _ in
					self.bind(key == BUTTON) {
					self.readSlot(key) { after in
						let same = after.map { after in
							Array(after[0..<7]) == plan.header
								&& plan.stages.enumerated().allSatisfy { Array(after[(8 + $0.offset * 9)..<(8 + $0.offset * 9 + 6)]) == $0.element }
						} ?? false
						self.profilesAt = .distantPast
						done(same, same ? (key == BUTTON ? "set on the machine's button" : "ready") : "written, but reading it back differs")
					}
					}
				}
			}
		}
	}

	/**
	 * Writes each block in turn, a pause between (the official app leaves about 50 ms). The machine now and then drops a
	 * write without a word; each is tried up to four times more, pausing longer each time: writing the same values again
	 * changes nothing.
	 */
	func writeAll(_ writes: [(Int, [Int])], _ done: @escaping (Bool) -> Void) {
		func next(_ index: Int, _ tries: Int) {
			guard index < writes.count else { return done(true) }
			let (address, values) = writes[index]
			Timer.scheduledTimer(withTimeInterval: tries == 0 ? 0.08 : Double(tries), repeats: false) { _ in
				self.send(registersFrame(address, values)) { echo in
					if echo != nil { return next(index + 1, 0) }
					if tries < 4 {
						say("no answer to a write at \(address); again")
						return next(index, tries + 1)
					}
					done(false)
				}
			}
		}
		next(0, 0)
	}
}

// MARK: - The scale

/**
 * An Acaia scale: the first Lunar (micro-USB, named ACAIAL1…) and Pearl speak on one characteristic, 2A80; a Pyxis or a newer
 * Lunar on a pair, 49535343-…. The protocol is pyacaia's (github.com/lucapinello/pyacaia): every message is EF DD, its
 * type, its payload and two checksum bytes; after connecting it wants an ID and a notification request, then streams its
 * weight as long as a heartbeat comes every few seconds. It is held only while it is wanted, to spare its battery.
 */
final class Scale: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
	static let prefixes = ["ACAIA", "LUNAR", "PEARL", "PROCH", "PYXIS"]
	static let oldStyle = CBUUID(string: "2A80")
	static let newCommand = CBUUID(string: "49535343-8841-43F4-A8D4-ECBE34729BB3")
	static let newWeight = CBUUID(string: "49535343-1E4D-4BD9-BA61-23C647249616")

	var central: CBCentralManager!
	var peripheral: CBPeripheral?
	var command: CBCharacteristic?
	var newStyle = false
	var wanted = false
	var connecting = false
	var buffer = [UInt8]()
	/** The last weight in grams, and when it came. */
	private(set) var weight = 0.0
	private(set) var weightAt = Date.distantPast
	private(set) var name = ""
	var heartbeat: Timer?
	/** Called with each weight as it comes. */
	var onWeight: (() -> Void)?

	override init() {
		super.init()
		central = CBCentralManager(delegate: self, queue: nil)
	}

	/** Connected and weighing: a weight came within the last two seconds. */
	var weighing: Bool { Date().timeIntervalSince(weightAt) < 2 }

	/** Connects while wanted, lets go when not. */
	func want(_ yes: Bool) {
		wanted = yes
		guard central.state == .poweredOn else { return }
		if yes, peripheral?.state != .connected, !connecting {
			connecting = true
			if let known = peripheral {
				central.connect(known)
				Timer.scheduledTimer(withTimeInterval: 10, repeats: false) { [weak self] _ in
					guard let self, known.state != .connected else { return }
					self.central.cancelPeripheralConnection(known)
					self.connecting = false
				}
				return
			}
			central.scanForPeripherals(withServices: nil)
			Timer.scheduledTimer(withTimeInterval: 8, repeats: false) { [weak self] _ in
				guard let self, self.connecting, self.peripheral == nil else { return }
				self.central.stopScan()
				self.connecting = false
			}
		} else if !yes, let peripheral, peripheral.state == .connected {
			central.cancelPeripheralConnection(peripheral)
		}
	}

	func tare() {
		send(encode(4, [0]))
		say("scale tared")
	}

	func centralManagerDidUpdateState(_ central: CBCentralManager) {
		if central.state == .poweredOn && wanted { want(true) }
	}

	func centralManager(_ central: CBCentralManager, didDiscover found: CBPeripheral, advertisementData: [String: Any], rssi: NSNumber) {
		let seen = found.name ?? (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? ""
		guard peripheral == nil, Scale.prefixes.contains(where: { seen.uppercased().hasPrefix($0) }) else { return }
		say("found scale \(seen)")
		name = seen
		central.stopScan()
		peripheral = found
		found.delegate = self
		central.connect(found)
	}

	func centralManager(_ central: CBCentralManager, didConnect connected: CBPeripheral) {
		connected.discoverServices(nil)
	}

	func centralManager(_ central: CBCentralManager, didFailToConnect failed: CBPeripheral, error: Error?) {
		connecting = false
	}

	func centralManager(_ central: CBCentralManager, didDisconnectPeripheral gone: CBPeripheral, error: Error?) {
		connecting = false
		command = nil
		heartbeat?.invalidate()
		weightAt = .distantPast
		say("scale let go")
	}

	func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
		for service in peripheral.services ?? [] { peripheral.discoverCharacteristics(nil, for: service) }
	}

	func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
		for characteristic in service.characteristics ?? [] {
			switch characteristic.uuid {
			case Scale.oldStyle:
				command = characteristic
				peripheral.setNotifyValue(true, for: characteristic)
			case Scale.newCommand:
				command = characteristic
				newStyle = true
			case Scale.newWeight:
				peripheral.setNotifyValue(true, for: characteristic)
			default:
				break
			}
		}
	}

	/** Once it notifies: the ID, the notification request (weight, battery, timer, keys, settings), and the heartbeat. */
	func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
		guard characteristic.isNotifying else { return }
		Timer.scheduledTimer(withTimeInterval: 0.3, repeats: false) { _ in
			self.send(encode(11, self.newStyle ? Array("012345678901234".utf8) : Array(repeating: 0x2D, count: 15)))
			self.send(encode(12, [9, 0, 1, 1, 2, 2, 5, 3, 4]))
			self.connecting = false
			say("scale ready: \(self.name)")
			self.heartbeat?.invalidate()
			self.heartbeat = Timer.scheduledTimer(withTimeInterval: 2.5, repeats: true) { _ in self.send(encode(0, [2, 0])) }
		}
	}

	func send(_ bytes: [UInt8]) {
		guard let peripheral, let command, peripheral.state == .connected else { return }
		peripheral.writeValue(Data(bytes), for: command, type: .withoutResponse)
	}

	/** Gathers messages: EF DD, the command, its length (with itself), the payload, two checksum bytes. */
	func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
		guard let value = characteristic.value else { return }
		buffer += [UInt8](value)
		while true {
			guard let start = (0..<max(0, buffer.count - 1)).first(where: { buffer[$0] == 0xEF && buffer[$0 + 1] == 0xDD }) else {
				if buffer.count > 64 { buffer.removeAll() }
				return
			}
			if start > 0 { buffer.removeFirst(start) }
			guard buffer.count >= 6 else { return }
			let end = Int(buffer[3]) + 5
			guard buffer.count >= end else { return }
			let message = Array(buffer[0..<end])
			buffer.removeFirst(end)
			read(message)
		}
	}

	/** Event messages (command 12): a weight (type 5), a heartbeat's answer that may carry one (11), a key with one (8). */
	func read(_ message: [UInt8]) {
		guard message.count > 5, message[2] == 12 else { return }
		let type = message[4]
		let payload = Array(message[5..<(message.count - 2)])
		var grams: Double?
		if type == 5 { grams = decodeWeight(payload) }
		if type == 11, payload.count > 3, payload[2] == 5 { grams = decodeWeight(Array(payload[3...])) }
		if type == 8, payload.count > 2, payload[1] == 5 { grams = decodeWeight(Array(payload[2...])) }
		if let grams {
			weight = grams
			weightAt = Date()
			onWeight?()
		}
	}
}

/** An Acaia message: EF DD, the type, the payload, and the sums of its even and its odd bytes. */
func encode(_ type: UInt8, _ payload: [UInt8]) -> [UInt8] {
	var even = 0
	var odd = 0
	for (index, byte) in payload.enumerated() {
		if index % 2 == 0 { even += Int(byte) } else { odd += Int(byte) }
	}
	return [0xEF, 0xDD, type] + payload + [UInt8(even & 0xFF), UInt8(odd & 0xFF)]
}

/** A weight: a 16-bit value, its decimals in byte 4, its sign in byte 5. */
func decodeWeight(_ p: [UInt8]) -> Double? {
	guard p.count >= 6 else { return nil }
	let value = Double(Int(p[1]) << 8 | Int(p[0]))
	let decimals = Int(p[4])
	guard (1...4).contains(decimals) else { return nil }
	let grams = value / pow(10, Double(decimals))
	return p[5] & 0x02 != 0 ? -grams : grams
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
		"header": Array(r[0..<7]),
		"weightMode": weightMode,
		"variablePressure": r[1] == 1,
		"totalFlow": r[4],
		"totalWeight": r[5],
		"stages": stages,
	]
}

/** A profile as the registers to write, within what a home machine should be asked: 1–10 stages, 12 bar, 10 mL/s, 120 s. */
func encode(_ p: [String: Any]) -> (header: [Int], stages: [[Int]], mode: Int)? {
	guard let stages = p["stages"] as? [[String: Any]], (1...10).contains(stages.count) else { return nil }
	let weightMode = (p["weightMode"] as? Bool) ?? false
	let variable = (p["variablePressure"] as? Bool) ?? true
	_ = variable
	let totalFlow = (p["totalFlow"] as? Int) ?? 0
	let totalWeight = (p["totalWeight"] as? Int) ?? 0
	guard (0...200).contains(totalFlow), (0...100).contains(totalWeight), weightMode ? totalWeight > 0 : totalFlow > 0 else { return nil }
	let old = (p["header"] as? [Int]) ?? [1, 1, 1, 1, 0, 0, 0]
	let byFlowAny = stages.contains { ($0["byFlow"] as? Bool) ?? false }
	let header = [weightMode ? 0 : 1, variable ? 1 : 0, 1, byFlowAny ? 1 : (old.count > 3 ? old[3] : 0),
		weightMode ? 0 : totalFlow, weightMode ? totalWeight : 0, old.count > 6 ? old[6] : 0]
	var rows = [[Int]]()
	for (index, stage) in stages.enumerated() {
		let seconds = (stage["seconds"] as? Int) ?? Int((stage["seconds"] as? Double) ?? 0)
		let pressure = (stage["pressure"] as? Double) ?? Double((stage["pressure"] as? Int) ?? 0)
		let flow = (stage["flow"] as? Double) ?? Double((stage["flow"] as? Int) ?? 0)
		let wait = (stage["wait"] as? Int) ?? 0
		let byFlow = (stage["byFlow"] as? Bool) ?? false
		guard (0...120).contains(seconds), (0...12).contains(pressure), (0...10).contains(flow), (0...30).contains(wait) else { return nil }
		rows.append([seconds, byFlow ? 0 : Int((pressure * 10).rounded()), byFlow ? Int((flow * 10).rounded()) : 0,
			index == stages.count - 1 ? 0 : wait, index == stages.count - 1 ? 1 : 0, byFlow ? 1 : 0])
	}
	return (header, rows, STAGE_MODE)
}

let args = CommandLine.arguments
if args.contains("--scale") {
	// Lita Bridge --scale: connect to the scale, print its weight twice a second for twenty seconds, and quit.
	let scale = Scale()
	scale.wanted = true
	Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { _ in
		say(scale.weighing ? String(format: "%.1f g", scale.weight) : "no weight yet")
	}
	Timer.scheduledTimer(withTimeInterval: 20, repeats: false) { _ in exit(0) }
	RunLoop.main.run()
}
let bridge = Bridge(mode: args.contains("--scan") ? .scan : args.contains("--once") ? .once : .watch)
_ = bridge
RunLoop.main.run()
