import { state } from './state.js';
import { dom } from './dom.js';
import { storage, loadFromStorage, saveToStorage, clearStorageAndRelogin } from './storage.js';
import { initSocket } from './socket.js';
import { initHandlers } from './handlers.js';
import { initGroups } from './groups.js';
import { initUpload, uploadAttachment } from './upload.js';
import { updateCurrentUserNick, adjustMessagesHeight, updateScrollButtonPosition, closeChat, cancelReply, cancelFile } from './ui.js';
import { initMessageNavigation, setupMessageClickNavigation } from './message-navigation.js';
import { playSelfSendSound } from './sounds.js';

let uploading = false;

export async function sendMessage() {
  if (!state.selectedChat || uploading) return;
  const text = dom.messageInput.value.trim();
  if (!text && !state.selectedFiles.length && !state.isEditing) return;
  const socket = window._socket;
  if (!socket) return;

  if (state.isEditing) {
    if (state.selectedChat.isGroup) {
      socket.emit('edit group message', { messageId: state.editingMessageId, newText: text, groupId: state.selectedChat.id });
    } else {
      socket.emit('edit message', { messageId: state.editingMessageId, newText: text, peerId: state.selectedChat.id });
    }
    state.isEditing = false;
    state.editingMessageId = null;
    dom.messageInput.value = '';
    dom.messageInput.style.height = 'auto';
    cancelReply();
    setTimeout(() => dom.messageInput.focus(), 300);
    return;
  }

  if (state.selectedFiles.length) {
    const files = state.selectedFiles;
    const chat = state.selectedChat;
    const replyTo = state.replyToMessage && { ...state.replyToMessage };
    const failed = [];
    let sent = 0;
    uploading = true;
    dom.sendBtn.disabled = true;
    cancelReply();
    cancelFile();
    dom.messageInput.value = '';
    dom.messageInput.style.height = 'auto';
    try {
      for (const [index, file] of files.entries()) {
        const progress = percent => {
          dom.sendBtn.textContent = `${index + 1}/${files.length} · ${percent}%`;
        };
        progress(0);
        try {
          const fileInfo = await uploadAttachment(file, progress);
          if (!socket.connected) throw new Error('Disconnected');
          const message = { text: sent === 0 ? text : '', fileInfo, replyTo };
          if (chat.isGroup) socket.emit('group message', { ...message, groupId: chat.id });
          else socket.emit('private message', { ...message, to: chat.id });
          sent++;
        } catch {
          failed.push(file.name);
        }
      }
      if (sent) playSelfSendSound();
      if (failed.length) alert('Не удалось отправить: ' + failed.join(', '));
    } finally {
      uploading = false;
      dom.sendBtn.textContent = 'Отправить';
      dom.sendBtn.disabled = !state.selectedChat;
    }
  } else {
    const replyToCopy = state.replyToMessage ? { id: state.replyToMessage.id, text: state.replyToMessage.text, fromName: state.replyToMessage.fromName } : null;
    cancelReply();
    if (state.selectedChat.isGroup) {
      socket.emit('group message', { groupId: state.selectedChat.id, text, replyTo: replyToCopy });
    } else {
      socket.emit('private message', { to: state.selectedChat.id, text, replyTo: replyToCopy });
    }
    playSelfSendSound();
    dom.messageInput.value = '';
    dom.messageInput.style.height = 'auto';
    scrollMessagesToBottom();
  }
}

function scrollMessagesToBottom() {
  const scroll = () => {
    dom.messagesDiv.scrollTop = dom.messagesDiv.scrollHeight;
  };
  requestAnimationFrame(() => {
    scroll();
    requestAnimationFrame(scroll);
  });
  setTimeout(scroll, 150);
}

export function init() {
  if (typeof window.io !== 'function') {
    dom.errorDiv.textContent = 'Не удалось загрузить чат. Проверьте соединение и обновите страницу.';
    return;
  }
  // Load saved
  const saved = loadFromStorage();
  if (saved.hasSaved) {
    state.currentUser = { id: saved.id, name: saved.name };
    dom.nameInput.value = saved.name;
    updateCurrentUserNick();
    const savedHistory = storage.getItem('chatHistory');
    if (savedHistory) {
      try { state.chatHistory = JSON.parse(savedHistory); for (let p in state.chatHistory) if (state.chatHistory[p].isTyping === undefined) state.chatHistory[p].isTyping = false; } catch(e) {}
    }
    const savedGroups = storage.getItem('groups');
    if (savedGroups) { try { state.groups = JSON.parse(savedGroups); } catch(e) {} }
    const savedGroupMessages = storage.getItem('groupMessages');
    if (savedGroupMessages) { try { state.groupMessages = JSON.parse(savedGroupMessages); } catch(e) {} }
    dom.errorDiv.textContent = 'Подключение к чату…';
  }

  const socket = initSocket();
  initHandlers(socket);
  initGroups(socket);
  initUpload(socket);
  initMessageNavigation();
  setupMessageClickNavigation();

  dom.changeNickBtn.addEventListener('click', clearStorageAndRelogin);
  dom.backBtn.addEventListener('click', closeChat);
  function preserveInputFocus(event) {
    if (document.activeElement === dom.messageInput) event.preventDefault();
  }
  for (const control of [dom.sendBtn, dom.uploadLabel, dom.cancelReplyBtn, dom.scrollDownBtn, dom.cancelFileBtn]) {
    control.addEventListener('pointerdown', preserveInputFocus);
    control.addEventListener('mousedown', preserveInputFocus);
  }
  dom.sendBtn.addEventListener('click', () => { sendMessage(); });
  dom.cancelReplyBtn.addEventListener('click', cancelReply);
  dom.clearChatBtn.addEventListener('click', () => {
    if (!state.selectedChat) return;
    if (confirm('Очистить всю историю?')) {
      if (state.selectedChat.isGroup) {
        state.groupMessages[state.selectedChat.id] = [];
        saveToStorage();
        dom.messagesDiv.innerHTML = '';
      } else {
        socket.emit('clear chat', { peerId: state.selectedChat.id });
      }
    }
  });

  dom.messageInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;

    // Shift+Enter / Ctrl+Enter / Cmd+Enter always insert a newline.
    if (e.shiftKey || e.ctrlKey || e.metaKey) return;

    // On phones and tablets Enter should insert a newline.
    // On desktop Enter sends the message.
    const isMobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
    if (!isMobile) {
      e.preventDefault();
      sendMessage();
    }
    // On mobile, leave the event untouched so the textarea inserts a newline
    // and the virtual keyboard stays in its normal editing mode.
  });
  dom.messageInput.addEventListener('input', function() {
    this.style.height = 'auto'; this.style.height = (this.scrollHeight) + 'px';
    if (!state.selectedChat || state.selectedChat.isGroup || !state.selectedChat.online) return;
    socket.emit('typing', { to: state.selectedChat.id });
    if (state.typingTimer) clearTimeout(state.typingTimer);
    state.typingTimer = setTimeout(() => { socket.emit('stop typing', { to: state.selectedChat.id }); }, 2000);
  });

  const updateViewport = () => {
    const wasAtBottom = dom.messagesDiv.scrollHeight - dom.messagesDiv.scrollTop - dom.messagesDiv.clientHeight < 80;
    if (window.visualViewport && window.innerWidth <= 768) {
      const viewport = window.visualViewport;
      document.documentElement.style.setProperty('--chat-viewport-height', `${viewport.height}px`);
      document.documentElement.style.setProperty('--chat-viewport-top', `${viewport.offsetTop}px`);
    } else {
      document.documentElement.style.setProperty('--chat-viewport-height', `${window.innerHeight}px`);
      document.documentElement.style.setProperty('--chat-viewport-top', '0px');
    }
    adjustMessagesHeight();
    updateScrollButtonPosition();
    if (wasAtBottom && state.selectedChat) {
      requestAnimationFrame(() => {
        dom.messagesDiv.scrollTop = dom.messagesDiv.scrollHeight;
        requestAnimationFrame(() => { dom.messagesDiv.scrollTop = dom.messagesDiv.scrollHeight; });
      });
    }
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateViewport);
    window.visualViewport.addEventListener('scroll', updateViewport);
  }
  window.addEventListener('resize', () => {
    updateViewport();
    if (window.innerWidth > 768) dom.chatMain.classList.remove('active');
    else if (state.selectedChat) dom.chatMain.classList.add('active');
    else dom.chatMain.classList.remove('active');
  });
  dom.messageInput.addEventListener('focus', () => {
    setTimeout(() => { updateViewport(); }, 100);
    setTimeout(() => { updateViewport(); }, 350);
  });
  dom.messageInput.addEventListener('blur', () => setTimeout(updateViewport, 100));

  const replyControls = '.own-reply-btn, .other-reply-btn, .reply-context';
  function keepComposerFocused(event) {
    if (document.activeElement === dom.messageInput && event.target.closest(replyControls)) {
      event.preventDefault();
    }
  }
  dom.messagesDiv.addEventListener('pointerdown', keepComposerFocused);
  dom.messagesDiv.addEventListener('mousedown', keepComposerFocused);
  dom.messagesDiv.addEventListener('click', event => {
    if (!event.target.closest(replyControls) && document.activeElement === dom.messageInput) {
      dom.messageInput.blur();
    }
  });

  dom.scrollDownBtn.addEventListener('click', () => { dom.messagesDiv.scrollTo({ top: dom.messagesDiv.scrollHeight, behavior: 'smooth' }); });
  dom.messagesDiv.addEventListener('scroll', () => {
    const threshold = 100;
    const atBottom = dom.messagesDiv.scrollHeight - dom.messagesDiv.scrollTop - dom.messagesDiv.clientHeight < threshold;
    dom.scrollDownBtn.style.display = atBottom ? 'none' : 'flex';
  });

  window.addEventListener('popstate', (event) => {
    if (event.state && event.state.screen === 'chatlist' && state.selectedChat) closeChat();
  });

  updateViewport();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
