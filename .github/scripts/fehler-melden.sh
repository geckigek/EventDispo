# Einbinden mit ".": Nennt bei einem Abbruch den gescheiterten Befehl in der Übersicht des Laufs.
melden() {
  # Nur die erste Zeile, mehrzeilige Meldungen schneidet GitHub ab
  echo "::error::Code $1 bei: $(head -n 1 <<< "$2")"
}
trap 'melden "$?" "$BASH_COMMAND"' ERR
