const express = require('express');
const { pushSubscriptions, sessionTokens } = require('../store');
const { getPublicKey } = require('../config/vapid');

const router = express.Router();

router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey: getPublicKey() });
});

router.post('/subscribe', (req, res) => {
  const { userId, token, subscription } = req.body || {};
  if (!token || sessionTokens.get(userId) !== token) return res.sendStatus(403);
  if (!userId || !subscription) return res.status(400).json({ error: 'Missing data' });
  let endpoint;
  try { endpoint = new URL(subscription.endpoint); } catch { return res.sendStatus(400); }
  const trustedHost = /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com|(?:[a-z0-9-]+\.)*push\.apple\.com)$/i;
  if (endpoint.protocol !== 'https:' || endpoint.port || endpoint.username || endpoint.password ||
      !trustedHost.test(endpoint.hostname) || typeof subscription.keys?.auth !== 'string' ||
      typeof subscription.keys?.p256dh !== 'string') return res.sendStatus(400);
  for (const [id, old] of pushSubscriptions) {
    if (id !== userId && old.endpoint === subscription.endpoint) pushSubscriptions.delete(id);
  }
  pushSubscriptions.set(userId, subscription);
  res.json({ ok: true });
});

module.exports = router;
