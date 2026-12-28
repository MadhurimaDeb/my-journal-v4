#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if command -v node >/dev/null 2>&1; then
  node start.mjs --open && exit 0
else
  echo "Install Node.js 24 LTS from https://nodejs.org/ and reopen Start Journal.command."
fi
printf 'Press Return to close this window.'
read -r ignored
