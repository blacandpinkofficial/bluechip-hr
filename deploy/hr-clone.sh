#!/usr/bin/env bash
# Runs on the server: puts the code in /opt/bluechip/app (fresh clone or update). The folder/service keep the old internal name on purpose.
set -e
sudo mkdir -p /opt/bluechip && sudo chown ubuntu:ubuntu /opt/bluechip
if [ -d /opt/bluechip/app/.git ]; then cd /opt/bluechip/app && git pull --ff-only; else git clone github-hr:blacandpinkofficial/bluechip-hr.git /opt/bluechip/app; fi
echo CLONED
