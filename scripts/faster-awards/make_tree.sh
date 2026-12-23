#!/usr/bin/env bash
# My app package with the untouched base award modules beside it (_base_*), for old-against-new runs.
set -e; T=/tmp/relay-review/faster-awards/tree; rm -rf $T; mkdir -p $T/backend; cp -r /home/user/wt/faster-awards/backend/app $T/backend/app; ln -s /home/user/wt/faster-awards/frontend $T/frontend
for m in profile_borders profile_badges border_impact; do git -C /home/user/Relay show origin/develop:backend/app/$m.py | sed -E 's/from \.(profile_borders|profile_badges) import/from ._base_\1 import/' > $T/backend/app/_base_$m.py; done
