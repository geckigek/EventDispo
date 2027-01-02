#!/usr/bin/env bash
# Wartet höchstens etwa eine Minute, bis die Seite antwortet. Direkt nach dem Start sind Abbrüche und 502 normal.
# -k: Für "localhost" stellt Caddy sein Zertifikat selbst aus.
set -euo pipefail
curl -kfsS -o /dev/null --max-time 10 --retry 60 --retry-delay 1 --retry-all-errors "$1" 2>/tmp/warten.log || {
  echo "::error::$1 war nach einer Minute nicht erreichbar: $(tail -n 1 /tmp/warten.log)"
  exit 1
}
