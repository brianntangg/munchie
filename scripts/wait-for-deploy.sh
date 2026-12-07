#!/usr/bin/env bash
# Waits until a deployed environment's /health reports the expected commit (and optional version) with a
# reachable database. Used after every deploy and rollback. Usage: wait-for-deploy.sh URL COMMIT [VERSION]
set -euo pipefail
url="${1%/}"; commit="$2"; version="${3:-}"; deadline=$((SECONDS + ${WAIT_SECONDS:-900}))
echo "Waiting for $url to run ${commit:0:7}${version:+ (version $version)}"
while (( SECONDS < deadline )); do
  body=$(curl -sS --max-time 20 "$url/health" || true)
  if [ -n "$body" ] && jq -e --arg c "$commit" --arg v "$version" \
      '.commit == $c and .database == "reachable" and ($v == "" or .version == $v)' <<<"$body" >/dev/null 2>&1; then
    echo "Live after ${SECONDS}s: $body"
    { echo '### Deployed'; echo '```json'; jq . <<<"$body"; echo '```'; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    exit 0
  fi
  echo "$(date -u +%H:%M:%S) not yet: ${body:-no response}"
  sleep 15
done
echo "::error::$url did not report commit $commit within the time limit"; exit 1
