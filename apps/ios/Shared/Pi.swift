import Foundation

/// What the app, its share sheet and its Shortcuts actions send to Pi themselves: a POST to a plugin's route at Pi's address,
/// signed in as the page is (Pi signs in by its token, not a cookie).
enum Pi {
    /// The status Pi answered with, or 0 without an address or an answer.
    static func post(_ path: String, query: [URLQueryItem]? = nil, type: String, body: Data?, timeout: TimeInterval = 60) async -> Int {
        guard let origin = Store.address,
              var url = URLComponents(url: origin.appendingPathComponent(path), resolvingAgainstBaseURL: false) else { return 0 }
        url.queryItems = query
        guard let target = url.url else { return 0 }
        var request = URLRequest(url: target, timeoutInterval: timeout)
        request.httpMethod = "POST"
        request.setValue(type, forHTTPHeaderField: "Content-Type")
        request.setValue(origin.absoluteString, forHTTPHeaderField: "Origin")
        if let token = Store.token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = body
        return ((try? await URLSession.shared.data(for: request))?.1 as? HTTPURLResponse)?.statusCode ?? 0
    }

    /// Text to Alfred, as a line of your own sent from the share sheet (Assistants' share route).
    static func toAlfred(_ text: String) async -> Int {
        await post("x/tung.assistants/share", type: "application/json",
                   body: try? JSONSerialization.data(withJSONObject: ["text": text]), timeout: 30)
    }

    /// Text into Scratch's list (`packages/scratch`).
    static func toScratch(_ text: String) async -> Int {
        await post("x/tung.scratch/add", type: "application/json",
                   body: try? JSONSerialization.data(withJSONObject: ["text": text, "from": "iPhone"]))
    }

    /// A file into Scratch's list, by its name.
    static func toScratch(file data: Data, name: String, type: String) async -> Int {
        await post("x/tung.scratch/file", query: [URLQueryItem(name: "name", value: name), URLQueryItem(name: "from", value: "iPhone")],
                   type: type, body: data, timeout: 120)
    }
}
