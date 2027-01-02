#!/usr/bin/env bash
# Lädt alle fremden Images aus docker-compose.prod.yml, damit "up" sie nicht mehr holen muss.
set -euo pipefail

laden() {
  local image=$1 versuch
  for versuch in 1 2 3; do
    docker pull -q "$image" && return
    echo "$image: Versuch $versuch fehlgeschlagen"
    sleep $((versuch * 5))
  done
  # Offizielle Images (ohne Benutzernamen) gibt es auch über Googles Spiegel von Docker Hub.
  if [[ $image != */* ]] && docker pull -q "mirror.gcr.io/library/$image"; then
    docker tag "mirror.gcr.io/library/$image" "$image"
    echo "::warning::$image kam vom Spiegel, Docker Hub war nicht erreichbar"
    return
  fi
  echo "::error::$image konnte nicht geladen werden"
  return 1
}

images=$(docker compose -f docker-compose.prod.yml --profile https config --images | tr -d '\r' | sort -u)
for image in $images; do
  if [[ $image != "$EVENTDISPO_IMAGE" ]]; then laden "$image"; fi
done
