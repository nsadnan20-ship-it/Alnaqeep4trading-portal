#!/usr/bin/env bash
set -euo pipefail

: "${SOURCE_DATABASE_URL:?SOURCE_DATABASE_URL is required}"
: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
: "${RESTORE_DRILL_ACK:?Set RESTORE_DRILL_ACK=I_UNDERSTAND_THIS_IS_A_DISPOSABLE_TARGET}"

if [[ "${RESTORE_DRILL_ACK}" != "I_UNDERSTAND_THIS_IS_A_DISPOSABLE_TARGET" ]]; then
  echo "Restore drill refused: acknowledgement value is invalid" >&2
  exit 1
fi

if [[ "${SOURCE_DATABASE_URL}" == "${RESTORE_DATABASE_URL}" ]]; then
  echo "Restore drill refused: source and restore database URLs must be different" >&2
  exit 1
fi

DUMP_PATH="${1:?Usage: restore-drill.sh <backup.dump>}"
CHECKSUM_PATH="${DUMP_PATH}.sha256"

if [[ ! -s "${DUMP_PATH}" ]]; then
  echo "Restore drill refused: dump is missing or empty" >&2
  exit 1
fi

if [[ -f "${CHECKSUM_PATH}" ]]; then
  sha256sum --check "${CHECKSUM_PATH}"
else
  echo "Restore drill refused: checksum file is missing" >&2
  exit 1
fi

pg_restore --list "${DUMP_PATH}" >/dev/null

# This target MUST be disposable. Clean only the target database supplied explicitly.
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --dbname="${RESTORE_DATABASE_URL}" \
  "${DUMP_PATH}"

psql "${RESTORE_DATABASE_URL}" -v ON_ERROR_STOP=1 -Atc \
  "select count(*) from pg_catalog.pg_tables where schemaname not in ('pg_catalog','information_schema');" \
  | awk '$1 > 0 { ok=1 } END { exit ok ? 0 : 1 }'

echo "Restore drill completed successfully against the isolated disposable database."
