/**
 * Shell lines for fake yt-dlp scripts that set `$file_prefix` and
 * `$metadata_prefix` to the file and metadata line prefixes of their `--print`
 * arguments. Each download prints those lines with a token of its own, and
 * ignores lines without it.
 */
/* eslint-disable no-template-curly-in-string -- shell parameter expansions */
export const READ_YT_DLP_LINE_PREFIXES = [
  'file_prefix=; metadata_prefix=',
  'for arg in "$@"; do',
  '  case "$arg" in',
  '    *__CEITOTUBE_FILE_*) rest="${arg#*__CEITOTUBE_FILE_}"; file_prefix="__CEITOTUBE_FILE_${rest%%__:*}__:" ;;',
  '    *__CEITOTUBE_METADATA_*) rest="${arg#*__CEITOTUBE_METADATA_}"; metadata_prefix="__CEITOTUBE_METADATA_${rest%%__:*}__:" ;;',
  '  esac',
  'done',
]
