const users = new Map();
const pushSubscriptions = new Map();
const lastSeen = new Map();

const groups = new Map();
const groupMessages = new Map();

module.exports = {
  users,
  pushSubscriptions,
  sessionTokens: new Map(),
  lastSeen,
  groups,
  groupMessages
};
