import Foundation

/// What the app, its share sheet and its Shortcuts actions send to Pi themselves: a POST to a plugin's route at Pi's address,
/// signed in as the page is (Pi signs in by its token, not a cookie).
enum Pi {
    /// The status Pi answered with, or 0 without an address or an answer.
    static func post(_ path: String, query: [URLQueryItem]? = nil, type: String, body: Data?, timeout: TimeInterval = 60) async -> Int {
        guard let origin = Store.address,
              var url = URLComponents(url: origin.appendingPathComponent(path), resolvingAgainstBaseURL: false) else { return 0 }
        url.queryItems = query
        return await send("POST", to: url.url, type: type, body: body, timeout: timeout).status
    }

    /// A request to Pi, signed in as the page is: the status (0 without an address or an answer) and what came back.
    private static func send(_ method: String, to target: URL?, type: String, body: Data?, timeout: TimeInterval) async -> (status: Int, data: Data) {
        guard let origin = Store.address, let target else { return (0, Data()) }
        var request = URLRequest(url: target, timeoutInterval: timeout)
        request.httpMethod = method
        request.setValue(type, forHTTPHeaderField: "Content-Type")
        request.setValue(origin.absoluteString, forHTTPHeaderField: "Origin")
        if let token = Store.token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = body
        guard let (data, answer) = try? await URLSession.shared.data(for: request) else { return (0, Data()) }
        return ((answer as? HTTPURLResponse)?.statusCode ?? 0, data)
    }

    /// A message to Alfred, as a line of your own (Assistants' share route): the words, and each file attached as the web chat
    /// attaches one. Pi says where it lands, the bytes go to Pi's own upload, and the message carries a chip for each.
    static func toAlfred(_ text: String, files: [(data: Data, name: String)] = []) async -> Int {
        var attached: [Any] = []
        for file in files {
            let spot = await send("POST", to: Store.address?.appendingPathComponent("x/tung.assistants/share/attach"), type: "application/json",
                                    body: try? JSONSerialization.data(withJSONObject: ["name": file.name]), timeout: 30)
            guard spot.status == 200,
                  let answer = try? JSONSerialization.jsonObject(with: spot.data) as? [String: Any],
                  let url = answer["url"] as? String, let ref = answer["file"] else { return spot.status == 200 ? 0 : spot.status }
            let landed = await send("PUT", to: URL(string: url, relativeTo: Store.address), type: "application/octet-stream", body: file.data, timeout: 300)
            guard landed.status == 200 else { return landed.status }
            attached.append(ref)
        }
        return await post("x/tung.assistants/share", type: "application/json",
                          body: try? JSONSerialization.data(withJSONObject: ["text": text, "files": attached]), timeout: 30)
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
