#!/bin/sh
# Runs a real opencode against the fake model server. Needs a built dist/.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
export HOME=/tmp/e2e-home TERM=xterm-256color
mkdir -p "$HOME/.config/opencode" /tmp/work
cp "$here/opencode.json" "$HOME/.config/opencode/opencode.json"
echo '{ "plugins": ["/app"] }' > "$HOME/.config/opencode/cli.json"
node "$here/mock.mjs" &
cd /tmp/work

fail() {
  echo "FAIL: $1" >&2
  printf '%s\n' "$2" >&2
  exit 1
}

# check <ran|asked> <command>
check() {
  echo original > victim
  out=$(timeout 120 opencode run --standalone --model mock/m "RUN<<$2>>" 2>&1) || true
  [ "$(cat victim 2>/dev/null)" = original ] || fail "$2 changed the file" "$out"
  case $1 in
    ran) printf '%s' "$out" | grep -q 'total ' || fail "$2 did not run" "$out" ;;
    asked) printf '%s' "$out" | grep -q 'permission requested: shell' || fail "$2 was not asked" "$out" ;;
  esac
  echo "ok $1: $2"
}

check ran 'ls -la'
check asked 'rm -f victim'
check asked 'echo pwned > victim'
check asked 'cat victim && rm victim'
check asked 'find . -name victim -delete'

screen() { tmux capture-pane -p -t t; }
wait_for() {
  for _ in $(seq 60); do
    screen | grep -q "$1" && return 0
    sleep 1
  done
  fail "TUI never showed: $1" "$(screen)"
}
type_command() {
  tmux send-keys -t t -l /gate-model
  wait_for 'Pick command gate model'
  tmux send-keys -t t Enter
  wait_for 'Command gate classifier'
}

tmux new-session -d -s t -x 140 -y 45 'opencode --standalone'
wait_for 'Ask anything'
tmux send-keys -t t -l 'RUN<<rm -f victim>>'
sleep 1
tmux send-keys -t t Enter
wait_for 'deletes the victim file'
screen
echo 'ok tui: reason shown'
tmux kill-server
tmux new-session -d -s t -x 140 -y 45 'opencode --standalone'
wait_for 'Ask anything'
type_command
tmux send-keys -t t -l Off
sleep 2
tmux send-keys -t t Enter
wait_for 'Command gate: off'
echo 'ok tui: picked Off'
type_command
screen | grep -q '. Off do not classify' || fail 'Off is not marked current' "$(screen)"
echo 'ok tui: choice kept'
tmux kill-server
