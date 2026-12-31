import Foundation
import MetricKit

/// The app's crashes, as iOS reports them (MetricKit, on the next start after one), go to Scratch on Pi (`packages/scratch`)
/// as "Pi Roam crash ….json", signed in as the page is. Each waits in Library/Crashes until Pi took it.
final class Crashes: NSObject, MXMetricManagerSubscriber {
    static let shared = Crashes()
    private let folder = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("Crashes")

    func start() {
        MXMetricManager.shared.add(self)
        send()
    }

    func didReceive(_ payloads: [MXDiagnosticPayload]) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let stamp = DateFormatter()
        stamp.dateFormat = "yyyy-MM-dd HH.mm.ss"
        for payload in payloads where !(payload.crashDiagnostics ?? []).isEmpty {
            let name = "Pi Roam crash \(stamp.string(from: payload.timeStampEnd)).json"
            try? payload.jsonRepresentation().write(to: folder.appendingPathComponent(name))
        }
        send()
    }

    /// Sends what waits; what Pi didn't take is tried again on the next start or return to the app.
    func send() {
        DispatchQueue.main.async { self.sendNow() }
    }

    private var sending = false

    private func sendNow() {
        guard !sending, Store.address != nil,
              let files = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil), !files.isEmpty else { return }
        sending = true
        Task { @MainActor in
            defer { sending = false }
            for file in files {
                guard let body = try? Data(contentsOf: file) else { continue }
                if await Pi.toScratch(file: body, name: file.lastPathComponent, type: "application/json") == 200 {
                    try? FileManager.default.removeItem(at: file)
                }
            }
        }
    }
}
