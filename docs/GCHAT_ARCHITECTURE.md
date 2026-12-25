# Gchat: البنية

## البيانات
| المسار | الحقول |
|---|---|
| `users/{uid}` | uid, name, email, createdAt, fcmTokens[] |
| `conversations/{a_b}` | members[2], lastMsg, lastTime, unreadCount{}, pinnedMsgId, pinnedMsgText, disappearAfter |
| `…/messages/{id}` | type, senderId, time, readBy[], text / imageUrl / audioUrl+duration / fileUrl+fileName+fileSize, replyTo{}, reactions{}, deleted, disappearAt, **expireAt** |
| `…/typing/{uid}` | isTyping |
| Storage | `chats/{a_b}/…` صور وصوت، `chats/{a_b}/files/…` مرفقات |

`expireAt` حقل جديد اختياري: الخادم يحذف ما يحمله فقط، فلا تُمس الرسائل القديمة.

## الخادم
- `notifyNewMessage`: إشعار عند كل رسالة.
- `purgeExpiredMessages`: كل دقيقة، يحذف ملفات الرسالة المنتهية ثم الرسالة. الواجهة تخفيها في لحظتها.

## إعادة الهيكلة المقترحة (تحتاج موافقة)
وحدات ES عادية بلا إطار ولا خطوة بناء: `src/{services,auth,chat,messages,storage,notifications,ui,utils}`، تُنقل وحدة وحدة مع تشغيل `tests/ui` بعد كل نقلة. تطبيق الأندرويد لا يتأثر.

المجموعات لاحقًا: `conversations` بمعرّف عشوائي و`type` و`roles`، وتبقى المحادثات الثنائية بشكلها. قواعد Storage تعتمد على `a_b` فتحتاج مسارًا منفصلًا للمجموعات.
