#!/bin/bash
# Roll the live site back to a prior deploy.sh backup.
#
# deploy.sh backs up s3://eric.kraw.cz to s3://kraw.cz/backups/<YYYY-MM-DD-HHMMSS>
# before every deploy (older backups are day-only, <YYYY-MM-DD>). This script:
#   1. Backs up the CURRENT live site (so the rollback itself is undoable).
#   2. Restores a previous backup onto the live site.
#
# Usage:
#   ./rollback.sh              # restore the most recent backup
#   ./rollback.sh 2026-08-20-143000   # restore a specific backup (any name from --list)
#   ./rollback.sh --list       # list available backups and exit

set -euo pipefail

PROFILE="eric"
LIVE="s3://eric.kraw.cz"
BACKUPS="s3://kraw.cz/backups"

if [ "${1:-}" = "--list" ]; then
  echo "Available backups:"
  aws s3 ls "$BACKUPS/" --profile "$PROFILE" | awk '{print $2}' | sed 's#/$##'
  exit 0
fi

if [ -n "${1:-}" ]; then
  TARGET_DATE="$1"
else
  # Dated deploy backups only: pre-rollback-* sorts after them and would undo the last rollback.
  # `|| true` so an empty listing reaches the message below instead of tripping pipefail.
  TARGET_DATE=$(aws s3 ls "$BACKUPS/" --profile "$PROFILE" | awk '{print $2}' | sed 's#/$##' \
    | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]{6})?$' | sort | tail -1 || true)
fi

if [ -z "$TARGET_DATE" ]; then
  echo "No backups found under $BACKUPS/. Nothing to roll back to."
  exit 1
fi

RESTORE_FROM="$BACKUPS/$TARGET_DATE"

if ! aws s3 ls "$RESTORE_FROM/" --profile "$PROFILE" >/dev/null 2>&1; then
  echo "Backup not found: $RESTORE_FROM"
  echo "Run './rollback.sh --list' to see available backups."
  exit 1
fi

read -r -p "Restore $RESTORE_FROM onto $LIVE? [y/N] " CONFIRM
if [[ ! "$CONFIRM" =~ ^[Yy]$ ]]; then
  echo "Aborted. Nothing changed."
  exit 1
fi

PRE_ROLLBACK_STAMP="pre-rollback-$(date "+%Y-%m-%d-%H%M%S")"
echo "Backing up current live site to $BACKUPS/$PRE_ROLLBACK_STAMP ..."
aws s3 cp "$LIVE/" "$BACKUPS/$PRE_ROLLBACK_STAMP" --recursive --profile "$PROFILE"

echo "Restoring $RESTORE_FROM to $LIVE ..."
# Bucket-to-bucket sync copies only when sizes differ or the source is newer, and a backup is
# always older than live. A same-size index.html (Vite hashes are fixed-length) would be skipped,
# so cp overwrites everything first; sync then only removes files the backup doesn't have.
aws s3 cp "$RESTORE_FROM/" "$LIVE" --recursive --profile "$PROFILE"
aws s3 sync "$RESTORE_FROM/" "$LIVE" --delete --profile "$PROFILE"

echo "Done. Live site restored from backup dated $TARGET_DATE."
echo "If this rollback was a mistake, restore it with:"
echo "  ./rollback.sh $PRE_ROLLBACK_STAMP"
