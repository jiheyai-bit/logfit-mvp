#!/usr/bin/env bash
# LogFit PWA 정적 파일을 worker/public/으로 복사한다. 배포 전 실행:
#   ./build.sh && npx wrangler deploy
set -euo pipefail
cd "$(dirname "$0")"
rm -rf public
mkdir -p public
cp ../index.html ../manifest.webmanifest ../service-worker.js public/
mkdir -p public/assets
cp -r ../assets/icons public/assets/
echo "public/ 준비 완료:"
find public -type f | sort
