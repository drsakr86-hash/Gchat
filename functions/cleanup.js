// Which Storage objects belong to an expired message. No Firebase calls here, so it can be tested (npm test).

// "https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<encoded path>?..." -> the path, only if it is inside this chat.
export function chatFilePath(url, chatId) {
  const m = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?#]+)/.exec(String(url || ''));
  if (!m) return null;
  let path;
  try { path = decodeURIComponent(m[1]); } catch { return null; }
  return path.startsWith(`chats/${chatId}/`) ? path : null;
}

export const messageFiles = (msg, chatId) =>
  [msg.imageUrl, msg.audioUrl, msg.fileUrl].map(u => chatFilePath(u, chatId)).filter(Boolean);
