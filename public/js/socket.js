import { state } from './state.js';
import { dom } from './dom.js';
import { generateClientId, urlB64ToUint8Array } from './utils.js';
import { storage } from './storage.js';
import { updateCurrentUserNick, buildChatList } from './ui.js';
import { enableSound } from './sounds.js';

export function initSocket() {
  const socket = io();
  window._socket = socket;


  const reportPageVisibility = () => {
    socket.emit('page visibility', { visible: document.visibilityState === 'visible' });
  };
  document.addEventListener('visibilitychange', reportPageVisibility);
  let identity = state.currentUser && { name: state.currentUser.name, userId: state.currentUser.id };
  function join() {
    socket.emit('join', { ...identity, token: storage.getItem('sessionToken') });
  }
  socket.on('connect', () => {
    reportPageVisibility();
    if (identity) join();
  });
  function showConnectionError() {
    dom.errorDiv.textContent = 'Нет связи с сервером. Повторяем подключение…';
    dom.loginDiv.style.display = 'block';
    dom.chatDiv.style.display = 'none';
  }
  socket.on('connect_error', showConnectionError);
  socket.on('disconnect', reason => {
    if (reason === 'io server disconnect') {
      dom.loginDiv.style.display = 'block';
      dom.chatDiv.style.display = 'none';
    } else showConnectionError();
  });
  document.addEventListener('click', enableSound, true);
  document.addEventListener('keydown', enableSound, true);

  function updateNotificationButton({ subscribed = false, error = false } = {}) {
    if (!dom.notificationBtn) return;
    const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
    if (!supported || subscribed) {
      dom.notificationBtn.style.display = 'none';
      return;
    }

    dom.notificationBtn.style.display = 'inline-block';
    dom.notificationBtn.disabled = false;
    if (Notification.permission === 'denied') {
      dom.notificationBtn.textContent = '🔕';
      dom.notificationBtn.title = 'Уведомления заблокированы в настройках браузера';
    } else if (error) {
      dom.notificationBtn.textContent = '⚠️';
      dom.notificationBtn.title = 'Не удалось подключить уведомления — нажмите, чтобы повторить';
    } else {
      dom.notificationBtn.textContent = '🔔';
      dom.notificationBtn.title = 'Включить уведомления';
    }
  }

  updateNotificationButton();

  dom.notificationBtn?.addEventListener('click', async () => {
    if (Notification.permission === 'denied') {
      alert('Уведомления заблокированы. Разрешите их в настройках сайта в браузере, затем обновите страницу.');
      return;
    }
    await subscribeToPush(true);
  });

  dom.joinBtn.addEventListener('click', () => {
    const name = dom.nameInput.value.trim();
    if (!name) return;
    if (name.length > 15) { dom.errorDiv.textContent = 'Имя слишком длинное (макс. 15 символов)'; return; }
    let userId = storage.getItem('userId');
    if (!userId) { userId = generateClientId(); storage.setItem('userId', userId); }
    identity = { name, userId };
    dom.errorDiv.textContent = 'Подключение к чату…';
    if (socket.connected) join();
    else socket.connect();
    // A fresh login is a user gesture, so browsers allow the permission prompt here.
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(p => {
        updateNotificationButton();
        if (p === 'granted' && state.currentUser) subscribeToPush();
      }).catch(() => updateNotificationButton());
    }
  });

  dom.nameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') dom.joinBtn.click(); });

  socket.on('joinError', (msg) => { dom.errorDiv.textContent = msg; });

  socket.on('joined', (user) => {
    state.currentUser = user;
    storage.setItem('userName', user.name);
    storage.setItem('userId', user.id);
    updateCurrentUserNick();
    storage.setItem('sessionToken', user.token);
    dom.errorDiv.textContent = '';
    dom.loginDiv.style.display = 'none';
    dom.chatDiv.style.display = 'flex';
    reportPageVisibility();
    subscribeToPush();
    history.replaceState({ screen: 'chatlist' }, '');
    startLastSeenTimer();
    socket.emit('get users');
  });

  async function subscribeToPush(requestPermission = false) {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      updateNotificationButton();
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm === 'default' && requestPermission) {
        perm = await Notification.requestPermission();
      }
      if (perm !== 'granted') {
        updateNotificationButton();
        return;
      }
      if (!state.currentUser || state.pushSubscriptionAttempted) return;
      state.pushSubscriptionAttempted = true;
      dom.notificationBtn.disabled = true;
      const publicKeyResp = await fetch('/api/vapid-public-key');
      if (!publicKeyResp.ok) throw new Error('Failed to get VAPID public key');
      const { publicKey } = await publicKeyResp.json();
      await navigator.serviceWorker.register('/service-worker.js');
      const registration = await navigator.serviceWorker.ready;
      const key = urlB64ToUint8Array(publicKey);
      let existing = await registration.pushManager.getSubscription();
      const previousKey = existing && existing.options && existing.options.applicationServerKey;
      if (existing && (!previousKey || String(new Uint8Array(previousKey)) !== String(key))) {
        await existing.unsubscribe();
        existing = null;
      }
      const subscription = existing || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key
      });
      const subscribeResp = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: state.currentUser.id, token: state.currentUser.token, subscription }) });
      if (!subscribeResp.ok) throw new Error('Failed to save push subscription');
      updateNotificationButton({ subscribed: true });
      state.pushSubscriptionAttempted = false;
    } catch (err) {
      state.pushSubscriptionAttempted = false;
      updateNotificationButton({ error: true });
      console.error('Push subscription error:', err);
    }
  }

  function startLastSeenTimer() {
    if (state.lastSeenTimer) clearInterval(state.lastSeenTimer);
    state.lastSeenTimer = setInterval(() => { buildChatList(); import('./ui.js').then(m => m.updateChatTitle()); }, 60000);
  }

  return socket;
}
