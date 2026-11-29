export function generateClientId() {
  return Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

export function urlB64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function linkify(text) {
  const fragment = document.createDocumentFragment();
  const pattern = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
  let start = 0;
  let match;
  while ((match = pattern.exec(text))) {
    fragment.append(document.createTextNode(text.slice(start, match.index)));
    const link = document.createElement('a');
    link.textContent = match[0];
    link.href = /^www\./i.test(match[0]) ? 'https://' + match[0] : match[0];
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'message-link';
    fragment.append(link);
    start = pattern.lastIndex;
  }
  fragment.append(document.createTextNode(text.slice(start)));
  return fragment;
}

export function formatLastSeen(timestamp) {
  const diff = Date.now() - timestamp;
  if (diff < 60000) return 'только что';
  if (diff < 3600000) return `${Math.floor(diff/60000)} мин. назад`;
  if (diff < 86400000) return `${Math.floor(diff/3600000)} ч. назад`;
  return new Date(timestamp).toLocaleDateString();
}

export function isVideoUrl(url) {
  return /\.(mp4|webm|ogg|mov|avi)$/i.test(url);
}
