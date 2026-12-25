# سجل التغييرات

## غير منشور: dev/security-reliability
- القواعد: رقم المحادثة مربوط بعضويها، تأكيد البريد، تحقق من الرسائل والملفات الشخصية والملفات المرفوعة.
- حذف الرسائل المختفية من الخادم (`purgeExpiredMessages` وفهرس `expireAt`).
- الواجهة: عرض آمن للنصوص، آخر 100 رسالة، عداد ذري لكل الأنواع، حالة مستقلة لكل محادثة، تنظيف عند الخروج.
- اختبارات قواعد موسّعة، واختبارات واجهة، وworkflow للتشغيل.

## النشر (بالترتيب، وكله يدوي)
1. فحص البيانات الحالية (في التقرير الأمني).
2. الفهرس والـ Functions: `firebase deploy --only firestore:indexes,functions`، وانتظر اكتمال الفهرس.
3. دمج الفرع في `main` (ينشر الموقع).
4. القواعد: `firebase deploy --only firestore:rules,storage`. قبل الخطوة 3 ستمنع الواجهة القديمة من بدء محادثة جديدة.
5. تجربة على موبايلين: دخول، محادثة جديدة، نص وصورة وصوت وملف، رسالة تختفي بعد 30 ثانية.

التراجع: `git revert` للدمج، وإعادة نشر القواعد من فرع `security/firestore-rules`.

## الاختبار
- `cd functions && npm test`
- `cd rules-test && npm install && npm test` (يحتاج Java 21 وfirebase-tools)
- `python3 tests/ui/test_ui.py` (Playwright؛ يستخدم Firebase مزيّفًا)
