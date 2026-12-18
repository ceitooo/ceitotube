# shellcheck shell=sh
# Appended to electron-builder's default package script by packageScripts.mjs.
# A package installed from a downloaded file adds the signed CeitoTube APT
# repository, so APT updates it like a package installed from the repository.
# Only new installations add it: an existing installation without it was set up
# that way on purpose, and APT installations already have the repository.
# Existing files, for example for a mirror, are never replaced.
ceitotube_sources=/etc/apt/sources.list.d/ceitotube.sources
ceitotube_keyring=/etc/apt/keyrings/ceitotube-archive-keyring.asc

ceitotube_write_keyring() {
  install -d -m 0755 /etc/apt/keyrings
  cat > "$ceitotube_keyring" <<'CEITOTUBE_KEYRING'
@ARCHIVE_KEYRING@
CEITOTUBE_KEYRING
  chmod 0644 "$ceitotube_keyring"
}

if [ "$1" = configure ] && [ -d /etc/apt/sources.list.d ]; then
  if grep -qsF "$ceitotube_keyring" "$ceitotube_sources"; then
    # Updates replace the key, for example after its expiry date was extended.
    ceitotube_write_keyring || true
  elif [ -z "$2" ] && [ ! -e "$ceitotube_sources" ] && [ ! -e "$ceitotube_keyring" ] &&
    ! grep -rqsF apt.ceitotube.org /etc/apt/sources.list /etc/apt/sources.list.d; then
    ceitotube_write_keyring && cat > "$ceitotube_sources" <<CEITOTUBE_SOURCES || true
Types: deb
URIs: https://apt.ceitotube.org
Suites: @SUITE@
Components: main
Architectures: $(dpkg --print-architecture)
Signed-By: $ceitotube_keyring
CEITOTUBE_SOURCES
  fi
fi
