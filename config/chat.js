export function chatTime(value) {
  if (!Array.isArray(value)) return value;
  const [year, month, day, hours = 0, minutes = 0, seconds = 0] = value;
  const pad = number => String(number).padStart(2, '0');
  return year + '-' + pad(month) + '-' + pad(day) + 'T' + pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
}

export function reconcileMessages(history, previous) {
  const confirmed = history.map(message => ({ ...message, timestamp: chatTime(message.timestamp) }));
  const claimed = new Set();
  const unconfirmed = previous.filter(message => {
    if (!message.pending) return false;
    const match = confirmed.findIndex((saved, index) => {
      return !claimed.has(index) && saved.senderId === message.senderId && saved.recipientId === message.recipientId
        && saved.contentType === message.contentType && saved.content === message.content
        && new Date(saved.timestamp).getTime() >= new Date(message.timestamp).getTime() - 2000;
    });
    if (match < 0) return true;
    claimed.add(match);
    return false;
  });
  return [...confirmed, ...unconfirmed].sort((left, right) => new Date(left.timestamp) - new Date(right.timestamp));
}

export function localChatTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, -1);
}
