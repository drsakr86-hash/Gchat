// «حذف عند الجميع»: the message is already emptied by its sender; its file goes from Storage too.
// No Firebase imports, so it can be tested on its own (npm test).
import { messageFiles } from './cleanup.js';

export async function removeUnsentFiles({ db, bucket, chatId, before, after }) {
  if (!before || !after || before.deleted === true || after.deleted !== true) return 0;
  const files = messageFiles(before, chatId);
  if (!files.length) return 0;
  // Anyone in the chat can write a message that points at somebody else's file and then unsend it.
  // So a file that another message still shows is kept.
  const all = await db.collection(`conversations/${chatId}/messages`).select('imageUrl', 'audioUrl', 'fileUrl').get();
  const used = new Set(all.docs.flatMap(d => messageFiles(d.data(), chatId)));
  const gone = files.filter(p => !used.has(p));
  await Promise.all(gone.map(p => bucket.file(p).delete({ ignoreNotFound: true })));
  return gone.length;
}
