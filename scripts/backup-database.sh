#!/usr/bin/env bash
set -euo pipefail

: "${SOURCE_DATABASE_URL:?SOURCE_DATABASE_URL is required}"

OUT_DIR="${BACKUP_OUTPUT_DIR:-recovery-artifacts}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_PATH="${OUT_DIR}/alamri-${STAMP}.dump"
CHECKSUM_PATH="${DUMP_PATH}.sha256"

mkdir -p "${OUT_DIR}"

pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --dbname="${SOURCE_DATABASE_URL}" \
  --file="${DUMP_PATH}"

if [[ ! -s "${DUMP_PATH}" ]]; then
  echo "Backup failed: dump is empty" >&2
  exit 1
fi

sha256sum "${DUMP_PATH}" > "${CHECKSUM_PATH}"
pg_restore --list "${DUMP_PATH}" >/dev/null

echo "Backup created and verified: ${DUMP_PATH}"
echo "Checksum: ${CHECKSUM_PATH}"
