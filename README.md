# Gchat للأندرويد

تطبيق أندرويد (`com.sakr.gchat`) بيفتح https://drsakr86-hash.github.io/Gchat/ ويضيف الإشعارات من Firebase، والكاميرا والميكروفون، ورفع وتنزيل الملفات.
كود الموقع نفسه في فرع `main`.

## البناء
1. افتح الفولدر في Android Studio.
2. ارفع `versionCode` و`versionName` في `app/build.gradle` لو دي نسخة جديدة.
3. Build > Generate App Bundles or APKs > Generate APKs. الناتج في `app/build/outputs/apk/debug`.

ابني من نفس الجهاز كل مرة: مفتاح التوقيع محفوظ عليه ومش موجود هنا، ومن غيره الموبايل مش هيقبل التحديث فوق النسخة القديمة.

## الملفات
- `MainActivity.java`: عرض الموقع والأذونات والملفات
- `PushService.java`: عرض إشعار الرسالة واستقبال المكالمة
- `CallAlert.java` و`IncomingCallActivity.java`: الرنين وشاشة المكالمة الواردة
- `WebBridge.java` و`assets/bridge.js`: الوصلة بين الموقع والتطبيق
- `res/values/firebase.xml`: بيانات مشروع Firebase (تعريفية، مش سرية)
