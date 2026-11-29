#!/usr/bin/env bash
# Lighthouse is only needed to measure, so it stays out of package.json. It is
# installed into its own folder at a fixed version, taking no package that is
# younger than three days.
#   bash scripts/install-lighthouse.sh <folder>
set -euo pipefail
npm install --prefix "$1" --no-fund --ignore-scripts \
  --before="$(date -u -d '3 days ago' +%Y-%m-%dT%H:%M:%SZ)" lighthouse@13.6.0 2>&1 | tee "$1-install.log"
! grep -i "deprecat" "$1-install.log" || exit 1
npm audit --prefix "$1" --audit-level=low
