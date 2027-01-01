#!/bin/sh
# Builds Lita Bridge into ~/Applications and starts it at login as a launch agent (README.md, "The Lita").
# It is signed with a certificate of its own, made once on this Mac in a keychain of its own (never the login keychain), so
# every build has the same signature and macOS keeps its Bluetooth permission: an ad-hoc signature is a fingerprint of the
# file, new with each build, and macOS asked again after every one.
set -eu
cd "$(dirname "$0")"
app="$HOME/Applications/Lita Bridge.app"
agent="$HOME/Library/LaunchAgents/tung.coffee.lita-bridge.plist"
logs="$HOME/Library/Logs/Lita Bridge.log"
mkdir -p "$app/Contents/MacOS"
cp Info.plist "$app/Contents/Info.plist"
xcrun swiftc -O -swift-version 5 -framework CoreBluetooth main.swift -o "$app/Contents/MacOS/lita-bridge"
signing="$HOME/Library/Application Support/Coffee Lita Bridge/signing"
keychain="$signing/signing.keychain-db"
name="Coffee Lita Bridge"
if [ ! -f "$keychain" ]; then
	mkdir -p "$signing"
	chmod 700 "$signing"
	# macOS's own openssl: its PKCS#12 is what `security import` can sign with (a newer OpenSSL's isn't).
	ssl=/usr/bin/openssl
	$ssl rand -hex 24 > "$signing/password"
	chmod 600 "$signing/password"
	cat > "$signing/cert.conf" <<CONF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = $name
[ext]
basicConstraints = critical,CA:false
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
CONF
	$ssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$signing/cert.conf" \
		-keyout "$signing/key.pem" -out "$signing/cert.pem" 2>/dev/null
	$ssl pkcs12 -export -inkey "$signing/key.pem" -in "$signing/cert.pem" -name "$name" \
		-out "$signing/identity.p12" -passout "file:$signing/password"
	security create-keychain -p "$(cat "$signing/password")" "$keychain"
	security set-keychain-settings "$keychain"
	security import "$signing/identity.p12" -k "$keychain" -P "$(cat "$signing/password")" -T /usr/bin/codesign
	security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$(cat "$signing/password")" "$keychain" >/dev/null
	rm -f "$signing/key.pem" "$signing/identity.p12"
fi
security unlock-keychain -p "$(cat "$signing/password")" "$keychain"
# Self-made, so macOS calls it untrusted; codesign still signs by its fingerprint, and the signature stays the same.
identity="$(security find-identity -p codesigning "$keychain" | grep -F "\"$name\"" | awk '{ print $2; exit }')"
# codesign finds a key only in the keychains searched: this one is added while it signs, and the list put back as it was.
searched="$(security list-keychains -d user | tr -d '"' | xargs)"
trap 'security list-keychains -d user -s $searched' EXIT
security list-keychains -d user -s $searched "$keychain"
codesign --force --sign "$identity" "$app"
security list-keychains -d user -s $searched
trap - EXIT
[ "${1:-}" = "--build" ] && { echo "built $app"; exit 0; }
cat > "$agent" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key><string>tung.coffee.lita-bridge</string>
	<key>ProgramArguments</key><array><string>$app/Contents/MacOS/lita-bridge</string></array>
	<key>RunAtLoad</key><true/>
	<key>KeepAlive</key><true/>
	<key>StandardOutPath</key><string>$logs</string>
	<key>StandardErrorPath</key><string>$logs</string>
	<key>EnvironmentVariables</key><dict><key>LITA_DEBUG</key><string>${LITA_DEBUG:-0}</string></dict>
</dict>
</plist>
PLIST
launchctl bootout "gui/$(id -u)/tung.coffee.lita-bridge" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$agent"
echo "running; its log is $logs"
