'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const manifestPath = path.join(root, 'manifest.webmanifest');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

assert.ok(fs.existsSync(manifestPath), 'manifest.webmanifest must exist');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.strictEqual(manifest.short_name, 'LogFit');
assert.strictEqual(manifest.start_url, './');
assert.strictEqual(manifest.display, 'standalone');
assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.type === 'image/png'));
assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.type === 'image/png'));
assert.match(html, /<link[^>]+rel=["']manifest["'][^>]+href=["']manifest\.webmanifest["']/i);
assert.match(html, /<meta[^>]+name=["']theme-color["']/i);

const serviceWorkerPath = path.join(root, 'service-worker.js');
assert.ok(fs.existsSync(serviceWorkerPath), 'service-worker.js must exist');
const serviceWorker = fs.readFileSync(serviceWorkerPath, 'utf8');
assert.match(serviceWorker, /logfit-shell-[a-z0-9-]+/i);
assert.match(serviceWorker, /addEventListener\(['"]install['"]/);
assert.match(serviceWorker, /addEventListener\(['"]activate['"]/);
assert.match(serviceWorker, /addEventListener\(['"]fetch['"]/);
assert.match(serviceWorker, /addEventListener\(['"]push['"]/);
assert.match(serviceWorker, /addEventListener\(['"]notificationclick['"]/);
assert.match(serviceWorker, /request\.mode === ['"]navigate['"]/);
assert.match(html, /navigator\.serviceWorker\.register\(['"]\.\/service-worker\.js['"]\)/);
assert.match(html, /typeof navigator !== ['"]undefined['"] && ['"]serviceWorker['"] in navigator/);
assert.match(html, /class=["']ask-result hidden["']/);
assert.match(html, /127\.0\.0\.1:8787\/api\/state/);
assert.match(html, /api\/dashboard-records/);

console.log('PASS PWA manifest, metadata, and service worker hooks are present');
