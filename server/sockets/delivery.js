const { users } = require('../store');

// A connected socket can belong to a suspended mobile tab. Keep each message
// until that recipient confirms saving it, including during a replay.
const inboxes = new Map();

function emitMessage(socket, message) {
  socket.emit(message.groupId ? 'group message' : 'private message', message);
}

function deliver(io, userId, message) {
  if (!inboxes.has(userId)) inboxes.set(userId, new Map());
  inboxes.get(userId).set(message.id, message);
  const socket = io.sockets.sockets.get(users.get(userId)?.socketId);
  if (socket) emitMessage(socket, message);
}

function replay(socket, userId) {
  for (const message of inboxes.get(userId)?.values() || []) emitMessage(socket, message);
}

function remove(userId, id) {
  const inbox = inboxes.get(userId);
  if (!inbox) return;
  inbox.delete(id);
  if (!inbox.size) inboxes.delete(userId);
}

function pendingPrivate(userId, senderId, id) {
  const message = inboxes.get(userId)?.get(id);
  if (message && !message.groupId && message.from === senderId) return message;
}

function clearPrivate(userId, senderId) {
  for (const message of inboxes.get(userId)?.values() || []) {
    if (!message.groupId && message.from === senderId) remove(userId, message.id);
  }
}

module.exports = { deliver, replay, remove, pendingPrivate, clearPrivate };
