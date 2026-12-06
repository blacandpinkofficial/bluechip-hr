#!/usr/bin/env bash
# Runs on the server (piped from SETUP-UNGALPRO-HR.bat). Makes a read-only GitHub deploy key just for this repo,
# under its own host alias so it never clashes with UngalPro's key. Prints OK when GitHub accepts it, else the public key.
set -e
K=~/.ssh/ungalpro_hr_deploy
[ -f "$K" ] || ssh-keygen -t ed25519 -N "" -C "ungalpro-hr-server" -f "$K" >/dev/null
grep -q "Host github-hr" ~/.ssh/config 2>/dev/null || printf '\nHost github-hr\n  HostName github.com\n  User git\n  IdentityFile %s\n  IdentitiesOnly yes\n' "$K" >> ~/.ssh/config
chmod 600 ~/.ssh/config
if ssh -o StrictHostKeyChecking=accept-new -T github-hr 2>&1 | grep -q "successfully authenticated"; then echo OK; else cat "$K.pub"; fi
