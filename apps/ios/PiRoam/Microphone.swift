import AVFoundation
import UIKit

/// The page's microphone, recorded by the app: WebKit ends a page's own microphone when the app leaves the screen and gives
/// no new one until it is back, while an app may keep recording in the background. The page gets the sound as its
/// `getUserMedia` stream (the bridge in `Page`), in chunks of 16-bit samples at the rate it asks for.
///
/// While the page holds it, the recording is started again whenever it stops: an interruption (beginning or ending), the
/// engine stopping, a change of microphone, a reset of iOS's media services, or a second without sound (only silence, or
/// no buffers at all). A real microphone never gives exact zeros.
final class Microphone {
    private var engine = AVAudioEngine()
    private var rate: Double = 0
    private var running = false
    /// When the last buffer with any sound came, on the main queue.
    private var sounded = Date()
    private var watchdog: Timer?
    private var failures = 0
    /// Restarts for silence since the last sound: each waits twice as long as the last, up to half a minute.
    private var hushed = 0
    /// Time iOS gives the app to start again after the recording stopped in the background, where nothing else keeps it awake.
    private var grace: UIBackgroundTaskIdentifier = .invalid
    /// Base64 of mono 16-bit samples, on the main queue.
    var heard: ((String) -> Void)?
    /// What happens to the recording, a line each, for the server's log (the page's `piroammicrophone` event).
    var said: ((String) -> Void)?

    init() {
        let center = NotificationCenter.default
        center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            guard let self, self.running else { return }
            let info = note.userInfo ?? [:]
            let kind = (info[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
            if kind == .began {
                let reason = (info[AVAudioSessionInterruptionReasonKey] as? UInt).flatMap(AVAudioSession.InterruptionReason.init)
                self.restart(because: "interrupted (\(Self.name(reason)))")
            } else {
                let resume = (info[AVAudioSessionInterruptionOptionKey] as? UInt).map { AVAudioSession.InterruptionOptions(rawValue: $0).contains(.shouldResume) } ?? false
                self.restart(because: "interruption ended\(resume ? " (should resume)" : "")")
            }
        }
        center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self, self.running else { return }
            // The engine is gone with them: a new one.
            self.engine.inputNode.removeTap(onBus: 0)
            self.engine = AVAudioEngine()
            self.observe()
            self.restart(because: "media services were reset")
        }
        center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] note in
            guard let self, self.running else { return }
            let reason = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt).flatMap(AVAudioSession.RouteChangeReason.init)
            self.say("route changed (\(reason.map { "\($0.rawValue)" } ?? "?")): \(Self.route())")
        }
        observe()
    }

    private var configuration: NSObjectProtocol?

    /// Headphones in or out stop the engine: it is started again, for the microphone there is now.
    private func observe() {
        if let configuration { NotificationCenter.default.removeObserver(configuration) }
        configuration = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            guard let self, self.running else { return }
            self.restart(because: "engine configuration changed")
        }
    }

    func start(rate: Double) -> Bool {
        if running { return true }
        guard AVAudioApplication.shared.recordPermission == .granted else {
            say("not allowed")
            return false
        }
        self.rate = rate
        running = begin()
        guard running else { return false }
        say("started at \(Int(rate)) Hz: \(Self.route())")
        failures = 0
        hushed = 0
        sounded = Date()
        watchdog = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.check() }
        return true
    }

    /// Each second: a stopped engine, or one that gave no sound for a second, is started again.
    private func check() {
        guard running else { return }
        if !engine.isRunning {
            restart(because: failures > 0 ? nil : "engine stopped")
        } else if Date().timeIntervalSince(sounded) > min(30, 1.2 * pow(2, Double(hushed))) {
            hushed += 1
            restart(because: failures > 0 ? nil : "silent for \(String(format: "%.1f", Date().timeIntervalSince(sounded))) s")
        }
    }

    /// Stops the engine and starts it again; a failed start is tried again each second by the watchdog.
    private func restart(because reason: String?) {
        if let reason { say(reason) }
        if grace == .invalid {
            grace = UIApplication.shared.beginBackgroundTask(withName: "microphone") { [weak self] in self?.endGrace() }
        }
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        sounded = Date()
        if begin() {
            say(failures > 0 ? "restarted after \(failures + 1) tries" : "restarted")
            failures = 0
            endGrace()
        } else {
            failures += 1
        }
    }

    private func endGrace() {
        guard grace != .invalid else { return }
        UIApplication.shared.endBackgroundTask(grace)
        grace = .invalid
    }

    /// Sets the phone's audio up to record, and records.
    private func begin() -> Bool {
        let session = AVAudioSession.sharedInstance()
        do {
            // Mixed with others: on an iPhone the page's sound plays from WebKit's own process, which counts as another app,
            // and would otherwise stop the recording as soon as the page plays anything.
            try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP])
            try session.setActive(true)
            // No voice processing (echo cancellation): it would cancel only the app's own sound, not the page's, and on an
            // iPhone it interrupts the page's audio, which then records nothing.
            let input = engine.inputNode
            let from = input.outputFormat(forBus: 0)
            let rate = rate
            guard from.sampleRate > 0, from.channelCount > 0 else { throw Failure("no microphone input (\(from))") }
            guard let to = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: rate, channels: 1, interleaved: true)
            else { throw Failure("no format at \(rate) Hz") }
            // installTap throws an Objective-C exception, which Swift can't catch and which ends the app, when a tap is already
            // on the bus or the format given differs from the microphone's (it changes with the route, such as AirPods). So
            // none is left on, no format is given, and the converter is made for the format the buffers come in.
            input.removeTap(onBus: 0)
            var converter: AVAudioConverter?
            input.installTap(onBus: 0, bufferSize: 2048, format: nil) { [weak self] buffer, _ in
                let from = buffer.format
                if converter?.inputFormat != from { converter = AVAudioConverter(from: from, to: to) }
                guard let converter else { return }
                let room = AVAudioFrameCount(Double(buffer.frameLength) * rate / from.sampleRate) + 16
                guard let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: room) else { return }
                var given = false
                converter.convert(to: out, error: nil) { _, status in
                    if given { status.pointee = .noDataNow; return nil }
                    given = true
                    status.pointee = .haveData
                    return buffer
                }
                guard out.frameLength > 0, let samples = out.int16ChannelData else { return }
                let count = Int(out.frameLength)
                var sound = false
                for i in 0..<count where samples[0][i] != 0 { sound = true; break }
                let data = Data(bytes: samples[0], count: count * 2).base64EncodedString()
                DispatchQueue.main.async {
                    guard let self else { return }
                    if sound { self.sounded = Date(); self.hushed = 0 }
                    self.heard?(data)
                }
            }
            engine.prepare()
            try engine.start()
            return true
        } catch {
            engine.inputNode.removeTap(onBus: 0)
            engine.stop()
            // The first failures, then one in thirty (the watchdog tries each second).
            if failures < 3 || failures % 30 == 0 { say("failed to start (try \(failures + 1)): \(error.localizedDescription)") }
            return false
        }
    }

    func stop() {
        guard running else { return }
        running = false
        watchdog?.invalidate()
        watchdog = nil
        engine.inputNode.removeTap(onBus: 0)
        // The audio session stays on: the page may still be speaking through it.
        engine.stop()
        endGrace()
        say("stopped")
    }

    private func say(_ line: String) { said?(line) }

    private struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ text: String) { errorDescription = text }
    }

    private static func name(_ reason: AVAudioSession.InterruptionReason?) -> String {
        switch reason {
        case .none: return "no reason given"
        case .some(.default): return "another app's audio"
        case .some(.builtInMicMuted): return "built-in microphone muted"
        case .some(.routeDisconnected): return "route disconnected"
        case let .some(other): return "reason \(other.rawValue)"
        }
    }

    private static func route() -> String {
        let route = AVAudioSession.sharedInstance().currentRoute
        let names = { (ports: [AVAudioSessionPortDescription]) in ports.map(\.portType.rawValue).joined(separator: "+") }
        return "in \(names(route.inputs)), out \(names(route.outputs))"
    }
}
