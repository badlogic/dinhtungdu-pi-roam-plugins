#!/bin/sh
# Builds Lita Bridge into ~/Applications and starts it at login as a launch agent (README.md, "The Lita").
# Rebuilding changes its ad-hoc signature: macOS may ask again to allow Bluetooth.
set -eu
cd "$(dirname "$0")"
app="$HOME/Applications/Lita Bridge.app"
agent="$HOME/Library/LaunchAgents/tung.coffee.lita-bridge.plist"
logs="$HOME/Library/Logs/Lita Bridge.log"
mkdir -p "$app/Contents/MacOS"
cp Info.plist "$app/Contents/Info.plist"
xcrun swiftc -O -swift-version 5 -framework CoreBluetooth main.swift -o "$app/Contents/MacOS/lita-bridge"
codesign --force --sign - "$app"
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
</dict>
</plist>
PLIST
launchctl bootout "gui/$(id -u)/tung.coffee.lita-bridge" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$agent"
echo "running; its log is $logs"
