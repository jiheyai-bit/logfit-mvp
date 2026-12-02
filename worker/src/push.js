// 웹푸시 구독 관리 + 발송 (RFC 8291/8292, Cloudflare Workers 호환).
// VAPID 공개키는 wrangler.toml [vars], 비공개키는 secret VAPID_PRIVATE_KEY.
import { buildPushPayload } from '@block65/webcrypto-web-push';

const SUBS_KEY = 'push.subs.v1';

function vapidKeys(env) {
  return {
    subject: 'https://logfit.jiheylab.com',
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
}

async function loadSubs(env) {
  try {
    const raw = await env.LOGFIT_KV.get(SUBS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];
  }
}

async function saveSubs(env, subs) {
  await env.LOGFIT_KV.put(SUBS_KEY, JSON.stringify(subs));
}

export async function addSubscription(env, subscription) {
  const sub = subscription || {};
  if (typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
    return { status: 400, body: { error: 'invalid_subscription' } };
  }
  if (!sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
    return { status: 400, body: { error: 'invalid_subscription_keys' } };
  }
  const subs = await loadSubs(env);
  const next = subs.filter((item) => item && item.endpoint !== sub.endpoint);
  next.push({ endpoint: sub.endpoint, expirationTime: sub.expirationTime || null, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, added_at: new Date().toISOString() });
  await saveSubs(env, next);
  return { status: 200, body: { ok: true, count: next.length } };
}

export async function removeSubscription(env, endpoint) {
  const subs = await loadSubs(env);
  const next = subs.filter((item) => item && item.endpoint !== endpoint);
  await saveSubs(env, next);
  return { status: 200, body: { ok: true, count: next.length } };
}

// 모든 구독자에게 알림을 보낸다. 만료(404/410)된 구독은 정리한다.
export async function sendPushToAll(env, data) {
  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) {
    return { sent: 0, failed: 0, error: 'vapid_not_configured' };
  }
  const subs = await loadSubs(env);
  if (!subs.length) return { sent: 0, failed: 0, error: 'no_subscribers' };
  const vapid = vapidKeys(env);
  let sent = 0;
  let failed = 0;
  const alive = [];
  for (const sub of subs) {
    try {
      const payload = await buildPushPayload(
        { data, options: { ttl: 3600, urgency: 'high' } },
        { endpoint: sub.endpoint, expirationTime: sub.expirationTime || null, keys: sub.keys },
        vapid,
      );
      const response = await fetch(sub.endpoint, payload);
      if (response.status === 404 || response.status === 410) { failed += 1; continue; }
      if (response.ok || response.status === 201) sent += 1; else failed += 1;
      alive.push(sub);
    } catch (error) {
      failed += 1;
      alive.push(sub);
    }
  }
  if (alive.length !== subs.length) await saveSubs(env, alive);
  return { sent, failed };
}
