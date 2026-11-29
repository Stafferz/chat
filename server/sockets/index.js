const { registerPresence } = require('./presence');
const { registerPrivate } = require('./private');
const { registerGroups } = require('./groups');
const { registerTyping } = require('./typing');

function registerSockets(io) {
  io.on('connection', (socket) => {
    console.log('Новое подключение:', socket.id);
    
    // All client events with arguments use a single object as their payload.
    socket.use(([event, payload], next) => {
      if (event === 'get users') return next();
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
      if ((payload.text != null && typeof payload.text !== 'string') ||
          (payload.newText != null && typeof payload.newText !== 'string')) return;
      if (payload.replyTo && (typeof payload.replyTo.id !== 'string' ||
          typeof payload.replyTo.text !== 'string')) return;
      if (payload.fileInfo && (typeof payload.fileInfo.url !== 'string' ||
          typeof payload.fileInfo.originalname !== 'string' || typeof payload.fileInfo.mimetype !== 'string')) return;
      next();
    });
    registerPresence(io, socket);
    registerPrivate(io, socket);
    registerGroups(io, socket);
    registerTyping(io, socket);
  });
}

module.exports = { registerSockets };
