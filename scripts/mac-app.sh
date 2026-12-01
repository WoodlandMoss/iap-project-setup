#!/bin/bash
# Run Assignment Tracker in the background on macOS, starting at login.
#
#   scripts/mac-app.sh install     start now and at every login
#   scripts/mac-app.sh restart     restart after pulling new code
#   scripts/mac-app.sh status      show whether it is running
#   scripts/mac-app.sh uninstall   stop it and remove the login item
#
# The app is served at http://localhost:3000 and keeps its data in
# data.sqlite in this project folder (the same file `npm start` uses).
set -euo pipefail

LABEL="com.assignment-tracker"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$HOME/Library/Logs/assignment-tracker.log"
PORT="${PORT:-3000}"
DOMAIN="gui/$(id -u)"

install() {
  local node
  node="$(command -v node || true)"
  if [ -z "$node" ]; then
    echo "Node.js was not found. Install it from https://nodejs.org and try again." >&2
    exit 1
  fi
  if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 && ! launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
    echo "Something is already using port $PORT. If it's 'npm start', press Ctrl+C there first." >&2
    exit 1
  fi
  (cd "$APP_DIR" && npm install --silent)
  mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$node</string>
    <string>$APP_DIR/src/index.js</string>
  </array>
  <key>WorkingDirectory</key><string>$APP_DIR</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PORT</key><string>$PORT</string>
    <key>DB_PATH</key><string>$APP_DIR/data.sqlite</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
  launchctl bootout "$DOMAIN/$LABEL" >/dev/null 2>&1 || true
  launchctl bootstrap "$DOMAIN" "$PLIST"
  sleep 1
  if curl -fsS "http://localhost:$PORT/health" >/dev/null 2>&1; then
    echo "Installed. Assignment Tracker is running at http://localhost:$PORT and will start at every login."
  else
    echo "Installed, but it did not answer yet. Check the log: $LOG" >&2
  fi
}

case "${1:-}" in
  install) install ;;
  restart)
    launchctl kickstart -k "$DOMAIN/$LABEL"
    echo "Restarted." ;;
  status)
    if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
      curl -fsS "http://localhost:$PORT/health" >/dev/null 2>&1 \
        && echo "Running at http://localhost:$PORT" \
        || echo "Installed but not answering. Log: $LOG"
    else
      echo "Not installed."
    fi ;;
  uninstall)
    launchctl bootout "$DOMAIN/$LABEL" >/dev/null 2>&1 || true
    rm -f "$PLIST"
    echo "Uninstalled. Your assignments are still in $APP_DIR/data.sqlite." ;;
  *)
    echo "Usage: scripts/mac-app.sh install | restart | status | uninstall" >&2
    exit 1 ;;
esac
