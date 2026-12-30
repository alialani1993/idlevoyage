#!/bin/sh
# Starts Idle Voyage through X11, because Wayland windows are not allowed to place themselves.
here=$(dirname "$(readlink -f "$0")")
set -- --ozone-platform=x11 "$@"
# Some systems, such as Ubuntu 24.04, block the browser sandbox for apps that were not installed.
# The game only ever opens its own files, so it can run without it there.
[ -u "$here/chrome-sandbox" ] || unshare -Ur true 2>/dev/null || set -- --no-sandbox "$@"
exec "$here/idle-voyage-app" "$@"
