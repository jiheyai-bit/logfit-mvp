#!/usr/bin/env bash
set -euo pipefail
export LOGFIT_RUNTIME_DIR=/home/jhkim/logfit-mvp/.logfit-runtime
export LOGFIT_FOLLOWUP_NUMBER=1
exec node /home/jhkim/logfit-mvp/scripts/logfit-weather-followup.js
