#!/bin/bash
# Stop only this project's Next.js listener.
# Never SIGKILL Grok, shells, browsers, or unrelated node processes.
# A previous version used `lsof -i :PORT` (all connection states) plus
# "any process with this repo open" and `kill -9`. That matched Grok
# (cwd is the repo) and macOS Control Center on :5000, killed the TUI,
# and left the terminal stuck in mouse-tracking mode.

set -u

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SELF_PID=$$
PARENT_PID=${PPID:-0}

is_protected() {
  local pid="$1"
  local cmd
  if [ -z "$pid" ] || [ "$pid" = "$SELF_PID" ] || [ "$pid" = "$PARENT_PID" ]; then
    return 0
  fi
  cmd="$(ps -p "$pid" -o command= 2>/dev/null || true)"
  [ -n "$cmd" ] || return 0
  case "$cmd" in
    grok\ *|*/grok\ *|*/grok)
      return 0
      ;;
  esac
  echo "$cmd" | grep -qiE '(^|[ /])grok([ /]|$)|/\.grok/|/Terminal\.app/|(^|/)(bash|zsh|sh|fish|login)( |$)|/(chrome|google|firefox|safari|browser|electron|ControlCenter|rapportd|Spotify)' && return 0
  return 1
}

is_next_listener() {
  local cmd="$1"
  echo "$cmd" | grep -qE 'next-server|[ /]next dev( |$)|/node_modules/next/dist/bin/next|[ /]\.bin/next( |$)'
}

stop_pid() {
  local pid="$1"
  local cmd="$2"
  echo "   Stopping Next.js pid $pid"
  echo "   $cmd"
  kill -TERM "$pid" 2>/dev/null || true
}

echo "Stopping Next.js for this NC cottage bakery..."

stopped=""
for PORT in 3000 3001; do
  # LISTEN only. ESTABLISHED clients (Grok curl, browsers, python) must not be killed.
  PIDS="$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | sort -u || true)"
  for PID in $PIDS; do
    if is_protected "$PID"; then
      echo "   Skipping protected pid $PID on port $PORT"
      continue
    fi
    CMD="$(ps -p "$PID" -o command= 2>/dev/null || true)"
    if ! is_next_listener "$CMD"; then
      echo "   Skipping non-Next listener pid $PID on port $PORT"
      continue
    fi
    CWD="$(lsof -a -nP -p "$PID" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1 || true)"
    if [ -n "$CWD" ] && [ "$CWD" != "$PROJECT_DIR" ]; then
      echo "   Skipping Next.js pid $PID (cwd $CWD, not this repo)"
      continue
    fi
    stop_pid "$PID" "$CMD"
    stopped="$stopped $PID"
  done
done

if [ -z "$stopped" ]; then
  echo "No Next.js listener on :3000/:3001 for this repo."
else
  sleep 1
  for PID in $stopped; do
    if ps -p "$PID" >/dev/null 2>&1; then
      CMD="$(ps -p "$PID" -o command= 2>/dev/null || true)"
      if is_next_listener "$CMD" && ! is_protected "$PID"; then
        echo "   pid $PID still alive; sending SIGKILL (Next.js only)"
        kill -KILL "$PID" 2>/dev/null || true
      fi
    fi
  done
fi

echo "Done. Restart with: npm run dev"
echo "If a killed TUI ever leaves mouse junk in the terminal, run: reset"
