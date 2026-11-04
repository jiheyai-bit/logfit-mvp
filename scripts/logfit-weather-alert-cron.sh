#!/usr/bin/env bash
set -euo pipefail
export LOGFIT_RUNTIME_DIR=/home/jhkim/logfit-mvp/.logfit-runtime
exec node /home/jhkim/logfit-mvp/scripts/logfit-weather-alert.js
