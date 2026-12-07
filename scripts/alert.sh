#!/usr/bin/env bash
# Raises an alert: opens (or comments on) one "incident" issue, which notifies everyone watching the repository,
# and posts to the team chat when ALERT_WEBHOOK_URL (a Discord or Slack incoming webhook) is set.
# Usage: alert.sh TITLE MESSAGE   (needs GH_TOKEN and GITHUB_REPOSITORY)
set -euo pipefail
title="$1"; body="$2"
gh label create incident --color B60205 --description "Production alert" --repo "$GITHUB_REPOSITORY" 2>/dev/null || true
open=$(gh issue list --repo "$GITHUB_REPOSITORY" --label incident --state open --json number --jq '.[0].number // empty')
if [ -n "$open" ]; then
  gh issue comment "$open" --repo "$GITHUB_REPOSITORY" --body "$body"
  echo "Commented on incident #$open"
else
  gh issue create --repo "$GITHUB_REPOSITORY" --label incident --title "$title" \
    --body "$body"$'\n\n'"Close this issue once production is healthy again (the uptime monitor closes it automatically on recovery)."
fi
if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
  payload=$(jq -n --arg t "🚨 Munchie: $title" --arg b "$body" '{content: ($t + "\n" + $b), text: ($t + "\n" + $b)}')
  curl -sS -o /dev/null -X POST -H 'content-type: application/json' -d "$payload" "$ALERT_WEBHOOK_URL" || echo "Webhook post failed"
fi
