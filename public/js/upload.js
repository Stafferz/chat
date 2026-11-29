import { state } from './state.js';
import { dom } from './dom.js';
import { cancelReply, cancelFile } from './ui.js';
import { playSelfSendSound } from './sounds.js';

export function initUpload(socket) {
  dom.cancelFileBtn.addEventListener('click', cancelFile);

  dom.fileUpload.addEventListener('change', () => {
    if (dom.fileUpload.files.length) {
      state.selectedFile = dom.fileUpload.files[0];
      dom.fileNameSpan.textContent = state.selectedFile.name;
      const file = state.selectedFile;
      dom.fileThumb.textContent = '';
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
          if (state.selectedFile !== file) return;
          const img = document.createElement('img');
          img.src = e.target.result;
          img.style.maxWidth = '30px'; img.style.maxHeight = '30px'; img.style.borderRadius = '4px';
          dom.fileThumb.appendChild(img);
        };
        reader.readAsDataURL(file);
      } else if (file.type.startsWith('video/')) dom.fileThumb.textContent = '🎥';
      else if (file.type.startsWith('audio/') || /\.mp3$/i.test(file.name)) dom.fileThumb.textContent = '🎵';
      else dom.fileThumb.textContent = '📎';
      dom.filePreview.style.display = 'flex';
    } else {
      cancelFile();
    }
  });

  dom.messageInput.addEventListener('paste', async (e) => {
    const items = (e.clipboardData || window.clipboardData).items;
    for (let item of items) {
      if (item.type.indexOf('image') === 0) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!state.selectedChat) { alert('Сначала выберите чат'); return; }
        const chat = state.selectedChat;
        const replyTo = state.replyToMessage && { ...state.replyToMessage };
        const formData = new FormData();
        formData.append('file', file);
        try {
          const res = await fetch('/upload', { method: 'POST', body: formData });
          if (!res.ok) throw new Error('Upload failed: ' + res.status);
          const data = await res.json();
          const fileInfo = { url: data.url, mimetype: data.mimetype, originalname: data.originalname };
          if (chat.isGroup) {
            socket.emit('group message', { groupId: chat.id, text: '', fileInfo, replyTo });
          } else {
            socket.emit('private message', { to: chat.id, text: '', fileInfo, replyTo });
          }
          playSelfSendSound();
        } catch (err) {
          console.error(err);
          alert('Не удалось загрузить изображение');
        }
        break;
      }
    }
  });
}
