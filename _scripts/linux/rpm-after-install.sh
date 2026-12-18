# shellcheck shell=sh
# Appended to electron-builder's default package script by packageScripts.mjs.
# A package installed from a downloaded file adds the signed CeitoTube RPM
# repository, so DNF or Zypper updates it like a package installed from the
# repository. Only new installations add it, and only when no repository with
# CeitoTube packages (including COPR) is configured yet. Existing files, for
# example for a mirror, are never replaced.
if [ "$1" = 1 ]; then
  if [ -d /etc/zypp/repos.d ]; then
    if [ ! -e /etc/zypp/repos.d/@REPOSITORY_ID@.repo ] &&
      ! grep -qsiE '^[[:space:]]*(baseurl|metalink|mirrorlist)[[:space:]]*=.*ceitotube' /etc/zypp/repos.d/*.repo; then
      cat > /etc/zypp/repos.d/@REPOSITORY_ID@.repo <<'CEITOTUBE_REPOSITORY' || true
[@REPOSITORY_ID@]
name=@REPOSITORY_NAME@
baseurl=@REPOSITORY_URL@
type=rpm-md
enabled=1
autorefresh=1
gpgcheck=1
repo_gpgcheck=1
gpgkey=https://rpm.ceitotube.org/ceitotube-repo-key.asc
CEITOTUBE_REPOSITORY
    fi
  elif [ -d /etc/yum.repos.d ]; then
    if [ ! -e /etc/yum.repos.d/@REPOSITORY_ID@.repo ] &&
      ! grep -qsiE '^[[:space:]]*(baseurl|metalink|mirrorlist)[[:space:]]*=.*ceitotube' /etc/yum.repos.d/*.repo; then
      cat > /etc/yum.repos.d/@REPOSITORY_ID@.repo <<'CEITOTUBE_REPOSITORY' || true
[@REPOSITORY_ID@]
name=@REPOSITORY_NAME@
baseurl=@REPOSITORY_URL@
enabled=1
gpgcheck=1
repo_gpgcheck=1
gpgkey=https://rpm.ceitotube.org/ceitotube-repo-key.asc
metadata_expire=@METADATA_EXPIRE@
CEITOTUBE_REPOSITORY
    fi
  fi
fi
