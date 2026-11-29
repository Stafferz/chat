import { state } from './state.js';

// Keep the current session usable in private mode or when the storage quota is full.
const memory = new Map();
export const storage = {
  getItem(key) {
    if (memory.has(key)) return memory.get(key);
    try { return window.localStorage.getItem(key); } catch { return null; }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
      memory.delete(key);
      return true;
    } catch { memory.set(key, value); return false; }
  },
  removeItem(key) {
    memory.set(key, null);
    try { window.localStorage.removeItem(key); } catch { /* Storage is disabled. */ }
  }
};

export function loadFromStorage() {
  const savedName = storage.getItem('userName');
  const savedId = storage.getItem('userId');
  if (savedName && savedId) {
    state.currentUser = { id: savedId, name: savedName };
    return { hasSaved: true, name: savedName, id: savedId };
  }
  return { hasSaved: false };
}

export function saveToStorage() {
  if (state.currentUser) {
    storage.setItem('userName', state.currentUser.name);
    storage.setItem('userId', state.currentUser.id);
  }
  const privateSaved = storage.setItem('chatHistory', JSON.stringify(state.chatHistory));
  storage.setItem('groups', JSON.stringify(state.groups));
  const groupsSaved = storage.setItem('groupMessages', JSON.stringify(state.groupMessages));
  return { privateSaved, groupsSaved };
}

export function clearStorageAndRelogin() {
  storage.removeItem('sessionToken');
  storage.removeItem('userName');
  storage.removeItem('userId');
  storage.removeItem('chatHistory');
  storage.removeItem('groups');
  storage.removeItem('groupMessages');
  location.reload();
}
