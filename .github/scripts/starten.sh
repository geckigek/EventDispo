#!/usr/bin/env bash
# Startet die Dienste. Beim Neustart in einen laufenden Stand bricht Docker gelegentlich ab, dann bis zu zweimal wiederholen.
# Die Meldung steht jedes Mal in der Übersicht des Laufs, damit die Ursache sichtbar bleibt.
set -euo pipefail

for versuch in 1 2 3; do
  docker compose -f docker-compose.prod.yml up -d 2>&1 | tee /tmp/starten.log && exit
  # In einer Zeile, mehrzeilige Meldungen schneidet GitHub ab
  meldung=$(tail -n 5 /tmp/starten.log | tr -s '\r\n' ' ')
  if [[ $versuch == 3 ]]; then break; fi
  echo "::warning::Start, Versuch $versuch fehlgeschlagen: $meldung"
  sleep 5
done
echo "::error::Start dreimal fehlgeschlagen: $meldung"
exit 1
