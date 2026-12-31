import AppIntents
import UniformTypeIdentifiers

/// Pi Roam's actions in Shortcuts and Siri: the share sheet's Send and Add to Scratch, without opening the app.
struct SendToAlfredIntent: AppIntent {
    static var title: LocalizedStringResource = "Send to Alfred"
    static var description = IntentDescription("Sends text, and pictures, voice memos or other files, to Alfred on Pi, as Send in Pi Roam's share sheet does, without opening the app.",
                                               searchKeywords: ["Pi", "assistant", "share", "message", "voice memo"])
    static var authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

    @Parameter(title: "Files", description: "A recording, pictures or other files, attached to the message. Text put here is sent as words.")
    var files: [IntentFile]?
    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true)) var text: String?

    // Files come first: what an earlier action makes (a recording, a photo) lands there whole. In the Text slot Shortcuts turns a
    // recording into its name.
    static var parameterSummary: some ParameterSummary { Summary("Send \(\.$files) to Alfred with \(\.$text)") }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        // Text given in the Files slot comes as a text file: it is sent as words, not as a file.
        let words = (files ?? []).filter { $0.type?.conforms(to: .plainText) == true }
        let files = (files ?? []).filter { $0.type?.conforms(to: .plainText) != true }
        let text = ([text ?? ""] + words.map { String(decoding: $0.data, as: UTF8.self) })
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.joined(separator: "\n\n")
        // Run on its own, with neither, it asks for the text.
        guard !text.isEmpty || !files.isEmpty else { throw $text.needsValueError("What should Alfred get?") }
        try Failure.check(await Pi.toAlfred(text, files: files.map { (data: $0.data, name: $0.filename) }))
        return .result(dialog: "Sent to Alfred.")
    }
}

struct AddToScratchIntent: AppIntent {
    static var title: LocalizedStringResource = "Add to Scratch"
    static var description = IntentDescription("Puts text, or pictures and files, in Scratch's list on Pi, as Add to Scratch in Pi Roam's share sheet does, without opening the app.",
                                               searchKeywords: ["Pi", "scratch pad", "inbox", "share"])
    static var authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

    @Parameter(title: "Text", inputOptions: String.IntentInputOptions(multiline: true)) var text: String?
    @Parameter(title: "Files", description: "Pictures or files to add, each as its own item.") var files: [IntentFile]?

    static var parameterSummary: some ParameterSummary { Summary("Add \(\.$text) to Scratch") { \.$files } }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let text = (text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let files = files ?? []
        // Run on its own, with neither, it asks for the text, as Send to Alfred does.
        guard !text.isEmpty || !files.isEmpty else { throw $text.needsValueError("What should go in Scratch?") }
        if !text.isEmpty { try Failure.check(await Pi.toScratch(text)) }
        for file in files {
            let type = file.type?.preferredMIMEType ?? UTType(filenameExtension: (file.filename as NSString).pathExtension)?.preferredMIMEType
            try Failure.check(await Pi.toScratch(file: file.data, name: file.filename, type: type ?? "application/octet-stream"))
        }
        return .result(dialog: "Added to Scratch.")
    }
}

struct PiRoamShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: SendToAlfredIntent(), phrases: ["Send to Alfred in \(.applicationName)", "Tell Alfred in \(.applicationName)"],
                    shortTitle: "Send to Alfred", systemImageName: "bubble.left")
        AppShortcut(intent: AddToScratchIntent(), phrases: ["Add to Scratch in \(.applicationName)"],
                    shortTitle: "Add to Scratch", systemImageName: "tray.and.arrow.down")
    }
}

private enum Failure: LocalizedError {
    case noPi, signedOut, unreachable(Int)

    /// Throws unless Pi took it.
    static func check(_ status: Int) throws {
        switch status {
        case 200: return
        case 0 where Store.address == nil: throw noPi
        case 401, 403: throw signedOut
        default: throw unreachable(status)
        }
    }

    var errorDescription: String? {
        switch self {
        case .noPi: return "Open Pi Roam once and enter Pi's address."
        case .signedOut: return "Pi Roam isn't signed in to Pi. Open it once and sign in."
        case .unreachable(0): return "Couldn't reach Pi."
        case let .unreachable(status): return "Pi answered \(status)."
        }
    }
}
