import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile, sendEmailVerification, sendPasswordResetEmail, reauthenticateWithCredential, EmailAuthProvider, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, addDoc, onSnapshot, query, orderBy, serverTimestamp, updateDoc, deleteDoc, limit, where, arrayUnion, arrayRemove, writeBatch, increment, deleteField, limitToLast, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";
import { getMessaging, getToken, deleteToken, isSupported } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js";


// ─── اللغة ─────────────────────────────────────────────────
// المفتاح هو النص العربي نفسه؛ أي نص مش موجود هنا بيظهر زي ما هو
const EN={"📞 مكالمة صوتية":"📞 Voice call","سبيكر":"Speaker","رسالة صوتية":"Voice message","اتصل تاني":"Call again","إرسال":"Send","مكالمة صادرة":"Outgoing call","مكالمة واردة":"Incoming call","مكالمة فائتة":"Missed call","لم يتم الرد":"Not answered","مكالمة مرفوضة":"Declined call","كان في مكالمة تانية":"Was on another call","مكالمة صوتية":"Voice call","كتم":"Mute","رد":"Answer","رفض":"Decline","إنهاء":"End","لازم تسمح بالميكروفون علشان المكالمة":"Allow the microphone to make calls","النت ضعيف، بنحاول تاني...":"Weak connection, retrying...","المكالمة اتقطعت":"Call dropped","تعذر الاتصال":"Could not connect","المكالمة انتهت":"Call ended","رفض المكالمة":"Call declined","في مكالمة تانية":"On another call","جاري الاتصال...":"Connecting...","بيرن...":"Ringing...","مفيش رد":"No answer","مكالمة صوتية واردة":"Incoming voice call","ادخل اسم المستخدم أو البريد الإلكتروني":"Enter a username or e-mail","اسم المستخدم أو البريد":"Username or e-mail","اسم المستخدم (مثال: ahmed_1)":"Username (e.g. ahmed_1)","اسم المستخدم من 3 إلى 20: حروف إنجليزي وأرقام و _ ويبدأ بحرف":"Username: 3-20 letters, digits or _, starting with a letter","اسم المستخدم ده محجوز":"That username is taken","اكتب اسم المستخدم أو البريد":"Enter a username or e-mail","⬇️ تحميل":"⬇️ Download"," (المشرف)":" (admin)","+ إضافة عضو":"+ Add member","أدخل البريد":"Enter an e-mail","أدخل البريد وكلمة المرور":"Enter e-mail and password","أدخل البريد وكلمة المرور الأول":"Enter e-mail and password first","أقصى عدد 50 عضو":"50 members at most","أمس":"Yesterday","أنت":"You","إزالة":"Remove","ابدأ المحادثة! 👋":"Say hello! 👋","ابدأ المحادثة...":"Start the chat...","لا توجد محادثات":"No chats yet","ابدأ محادثة جديدة 👆":"Start a new one 👆","اتبعتت":"Sent","اتحفظ":"Saved","اترسلت":"Sent","اتضاف":"Added","اتقرت":"Read","اتنسخت":"Copied","افتح إعدادات Chrome وسمح للميكروفون والكاميرا":"Allow the microphone and camera in Chrome settings","اكتب اسم المجموعة":"Enter a group name","اكتب البريد الإلكتروني الأول ثم اضغط نسيت كلمة المرور":"Type your e-mail first, then tap Forgot password","اكتب بريد العضو":"Enter the member's e-mail","اكمل كل البيانات":"Fill in all fields","اكمل كل الحقول":"Fill in all fields","الأحد":"Sunday","الاثنين":"Monday","الثلاثاء":"Tuesday","الأربعاء":"Wednesday","الخميس":"Thursday","الجمعة":"Friday","السبت":"Saturday","اليوم":"Today","التطبيق يحتاج إذن الميكروفون للرسائل الصوتية":"Microphone permission is needed for voice messages","الخروج من المجموعة؟":"Leave the group?","الرسالة أطول من 10000 حرف":"The message is over 10,000 characters","الصورة أكبر من 10MB":"The photo is over 10MB","الصورة أكبر من 5MB":"The photo is over 5MB","الكاميرا":"Camera","الميكروفون":"Microphone","المحادثة دي فيها مشكلة، ما تبعتش فيها":"This chat has a problem, do not send in it","المحادثة دي ما بقتش متاحة":"This chat is no longer available","المحظورين":"Blocked people","الملف أكبر من 25MB":"The file is over 25MB","انت مضاف تلقائياً":"You are added automatically","بريد العضو":"Member's e-mail","بريد عضو جديد":"New member's e-mail","تأكد من إذن الكاميرا في إعدادات Chrome":"Check the camera permission in Chrome settings","تعديل الرسالة":"Edit message","تعذر إرسال الرسالة":"Could not send the message","تعذر إعادة التوجيه":"Could not forward","تعذر إنشاء المجموعة":"Could not create the group","تعذر الحذف":"Could not delete","تعذر الحفظ":"Could not save","تعذر الخروج من المجموعة":"Could not leave the group","تعذر بدء المحادثة":"Could not start the chat","تعذر تعديل الرسالة":"Could not edit the message","تعذر تنفيذ الطلب":"Could not do that","تعذر حذف المحادثة":"Could not delete the chat","تعذر حفظ الإعدادات":"Could not save settings","تعذر رفع الصورة":"Could not upload the picture","تعذر قراءة الصورة":"Could not read the picture","جاري الإرسال":"Sending","جاري الإرسال...":"Sending...","جاري الإنشاء...":"Creating...","جاري الحذف...":"Deleting...","جاري الدخول...":"Signing in...","حاول تاني بعد شوية":"Try again later","حذف الرسالة":"Delete message","حذف المجموعة؟":"Delete the group?","حذف المحادثة عندك بس؟":"Delete this chat for you only?","حذف المحادثة عندي بس":"Delete chat for me only","حذف المحادثة؟":"Delete the chat?","حذف عند الجميع (تراجع عن الإرسال)":"Delete for everyone (unsend)","حذف عندي":"Delete for me","حذف عندي بس":"Delete for me only","حذف نهائي":"Delete permanently","حظر":"Block","حظر الشخص ده؟":"Block this person?","حفظ الاسم":"Save name","خروج":"Leave","دخول":"Sign in","رسائلها هتختفي عندك ومفيش استرجاع، وهتفضل موجودة عند الباقيين.":"Its messages disappear for you, with no undo. Others keep them.","رسالة جديدة":"New message","ضيف عضو واحد على الأقل":"Add at least one member","عضو":"Member","فشل رفع الصوت":"Voice upload failed","فشل رفع الصورة":"Photo upload failed","فشل رفع الملف":"File upload failed","كل الرسائل والملفات هتتمسح عند كل الأعضاء ومفيش استرجاع.":"All messages and files are deleted for every member, with no undo.","كل الرسائل والملفات هتتمسح عندك وعند الطرف التاني ومفيش استرجاع.":"All messages and files are deleted for both of you, with no undo.","كلمة المرور 6 حروف على الأقل":"Password: at least 6 characters","كلمة المرور الجديدة 6 حروف على الأقل":"New password: at least 6 characters","كلمة المرور الجديدة مش متطابقة":"The new passwords do not match","كلمة المرور الحالية غلط":"Current password is wrong","تعذر البحث، حاول بعد دقيقة":"Search failed, try again in a minute","مش لاقي المستخدم ده":"No user with that e-mail","مش ممكن تكلم نفسك 😄":"You can't chat with yourself 😄","مش هتشوف رسائلها بعد كده.":"You won't see its messages any more.","مش هيقدر يبعتلك رسائل في المحادثة الخاصة. المجموعات المشتركة مش بتتأثر.":"They can't message you privately. Shared groups are not affected.","مفيش محادثات تانية":"No other chats","ملف":"File","موجود في المجموعة بالفعل":"Already in the group","نوع الملف ده غير مسموح":"This file type is not allowed","وصلت":"Delivered","يحتاج إذن للكاميرا - اضغط منح الإذن":"Camera permission needed - tap Allow","⏳ جاري الإرسال...":"⏳ Sending...","⏳ جاري تفعيل الإشعارات...":"⏳ Turning notifications on...","⚠️ البريد الإلكتروني ده مش مسجل":"⚠️ That e-mail is not registered","⚠️ تعذر تفعيل الإشعارات، اضغط للمحاولة":"⚠️ Notifications failed, tap to retry","⚠️ لازم تأكد إيميلك الأول! افتح الرسالة اللي اتبعتلك واضغط على رابط التأكيد":"⚠️ Confirm your e-mail first: open the message we sent and tap the link","⚠️ وصلت للحد الأقصى (20 جهاز). سجّل خروج من جهاز قديم واضغط هنا":"⚠️ Device limit (20) reached. Sign out of an old device and tap here","⛔ حظر":"⛔ Block","✅ إيميلك متأكد بالفعل! يمكنك الدخول":"✅ Your e-mail is already confirmed, you can sign in","✅ تم إرسال رابط إعادة تعيين كلمة المرور على بريدك! تحقق من الـ Spam لو مش لاقيه":"✅ A reset link was sent. Check Spam if you cannot find it","✅ تم إنشاء الحساب! راجع إيميلك وأكد عنوانك قبل الدخول":"✅ Account created! Confirm your e-mail before signing in","✅ تم تغيير كلمة المرور بنجاح!":"✅ Password changed!","📧 تم إرسال رسالة تأكيد جديدة! راجع الإيميل":"📧 A new confirmation e-mail was sent","🔔 إلغاء الكتم":"🔔 Unmute","🔔 تفعيل الإشعارات":"🔔 Turn on notifications","🔕 الإشعارات مقفولة من إعدادات المتصفح":"🔕 Notifications are blocked in browser settings","🔕 الإشعارات مقفولة من إعدادات الموبايل":"🔕 Notifications are off in phone settings","🔕 كتم 8 ساعات":"🔕 Mute for 8 hours","🔕 كتم أسبوع":"🔕 Mute for a week","🔕 كتم على طول":"🔕 Mute always","🗑️ حذف المجموعة للجميع":"🗑️ Delete group for everyone","🗑️ حذف المحادثة عند الطرفين":"🗑️ Delete chat for both sides","🚪 الخروج من المجموعة":"🚪 Leave group","🗑️ حذف المحادثة":"🗑️ Delete chat","معدّلة":"edited","↪️ رسالة موجّهة":"↪️ Forwarded","🚫 تم حذف هذه الرسالة":"🚫 This message was deleted","خطأ: ":"Error: ","🚫 تم حذف رسالة":"🚫 A message was deleted","📷 صورة":"📷 Photo","🎤 رسالة صوتية":"🎤 Voice message","⏱️ رسالة تختفي":"⏱️ Disappearing message","يكتب...":"is typing...","رسائل تختفي بعد":"Disappear after","يحتاج إذن لـ:":"Permission needed for:"," و ":" and ","تواصل مع أصدقائك في لحظة":"Stay close to your friends","تسجيل دخول":"Sign in","حساب جديد":"New account","البريد الإلكتروني":"E-mail","كلمة المرور":"Password","🔑 نسيت كلمة المرور؟":"🔑 Forgot password?","إعادة إرسال التأكيد":"Resend confirmation","الاسم":"Name","اسمك":"Your name","إنشاء حساب":"Create account","الرسائل":"Chats","تغيير الثيم":"Change theme","👤 حسابي":"👤 My profile","⚙️ الإعدادات":"⚙️ Settings","🔑 تغيير كلمة السر":"🔑 Change password","🚪 خروج":"🚪 Sign out","بحث...":"Search...","+ محادثة":"+ Chat","👥 مجموعة":"👥 Group","جاري التحميل...":"Loading...","اختر محادثة أو ابدأ واحدة جديدة":"Choose a chat or start a new one","رجوع":"Back","بحث في المحادثة":"Search in chat","رسائل تختفي":"Disappearing messages","خيارات المحادثة":"Chat options","ابحث في الرسائل...":"Search messages...","الأقدم":"Older","الأحدث":"Newer","إغلاق":"Close","يحتاج إذن للميكروفون":"Microphone permission needed","منح الإذن":"Allow","صورة جاهزة":"Photo ready","جاري التسجيل...":"Recording...","إلغاء":"Cancel","انت حاظر الشخص ده":"You blocked this person","إلغاء الحظر":"Unblock","إيموجي":"Emoji","مرفق":"Attach","اكتب رسالة...":"Write a message...","كاميرا":"Camera","تسجيل صوتي":"Voice message","💬 بدء محادثة جديدة":"💬 New chat","ادخل البريد الإلكتروني للشخص":"Enter the person's e-mail","ابدأ":"Start","👥 مجموعة جديدة":"👥 New group","اسم المجموعة":"Group name","+ إضافة العضو":"+ Add member","إنشاء":"Create","إعادة توجيه إلى":"Forward to","اضغط على الصورة لتغييرها":"Tap the picture to change it","نبذة عنك":"About you","حفظ":"Save","اللغة":"Language","إخفاء «تمت القراءة»":"Hide read receipts","لما تخفيها، مش هتشوف انت كمان مين قرا رسائلك.":"While hidden, you also won't see who read yours.","ساعات الهدوء":"Quiet hours","من":"From","إلى":"to","مفيش إشعارات في الوقت ده، والرسائل بتوصل عادي.":"No notifications during this time; messages still arrive.","⏱️ الرسائل المختفية":"⏱️ Disappearing messages","↩️ رد":"↩️ Reply","😍 تفاعل":"😍 React","📋 نسخ":"📋 Copy","✏️ تعديل":"✏️ Edit","↪️ إعادة توجيه":"↪️ Forward","📌 تثبيت":"📌 Pin","🗑️ حذف":"🗑️ Delete"};
const LANG=localStorage.getItem('gchat-lang')==='en'?'en':'ar';
const LOCALE=LANG==='en'?'en-GB':'ar-EG',SEP=LANG==='en'?', ':'، ';
const tr=ar=>LANG==='en'?EN[ar]??ar:ar;
// ملخصات الرسائل بتتحفظ بالعربي، وبتتترجم عند العرض (وممكن يسبقها اسم المرسل في المجموعة)
function show(v){
  const text=String(v??'');
  if(LANG!=='en')return text;
  for(const k of ['📷 صورة','🎤 رسالة صوتية','⏱️ رسالة تختفي','🚫 تم حذف رسالة'])
    if(text===k||text.endsWith(': '+k))return text.slice(0,-k.length)+EN[k];
  return text;
}
// نصوص الصفحة الثابتة تتترجم مرة واحدة قبل ما يظهر أي كلام من المستخدمين
if(LANG==='en'){
  document.documentElement.lang='en';document.documentElement.dir='ltr';document.body.classList.add('en');
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let n;(n=walk.nextNode());){
    const k=n.nodeValue.trim();
    if(EN[k]&&!['SCRIPT','STYLE'].includes(n.parentNode.nodeName))n.nodeValue=n.nodeValue.replace(k,EN[k]);
  }
  document.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el=>['placeholder','title','aria-label'].forEach(a=>{
    const k=el.getAttribute(a);if(k&&EN[k])el.setAttribute(a,EN[k]);
  }));
}
window.setLang=l=>{
  localStorage.setItem('gchat-lang',l);
  if(!me)return location.reload();
  saveSettings({lang:l}).finally(()=>location.reload());
};

const FC = {
  apiKey:"AIzaSyDWkoKwK7sgKOQ-8eTiMaLtCX0NwbWQC7Y",
  authDomain:"chat-641b0.firebaseapp.com",
  projectId:"chat-641b0",
  storageBucket:"chat-641b0.firebasestorage.app",
  messagingSenderId:"438618691190",
  appId:"1:438618691190:web:9dd86082d9ba927366b157"
};

const fbApp=initializeApp(FC);
const auth=getAuth(fbApp);
const db=getFirestore(fbApp);
const storage=getStorage(fbApp);
const functions=getFunctions(fbApp);

// ─── NOTIFICATIONS ────────────────────────────────────────
// الإشعار والتطبيق مقفول بيبعته السيرفر (functions/index.js) وبيعرضه firebase-messaging-sw.js.
// كل جهاز له مفتاح توقيع خاص بيه (مش بيخرج من المتصفح)، والسيرفر هو اللي بيربط توكن الإشعارات بالحساب.
// لو المتصفح ما يدعمش WebCrypto أو IndexedDB بنفضل على الطريقة القديمة (users/{uid}.fcmTokens).
let pushToken=null,registeredToken=null,rotatedThisRun=false,pushChain=Promise.resolve();
// عملية واحدة في المرة (وكمان بين التبويبات)
function pushSerial(fn){
  const run=()=>navigator.locks?navigator.locks.request('gchat-push',fn):fn();
  return pushChain=pushChain.then(run,run).catch(e=>console.warn('push',e.code||e.name));
}

// IndexedDB: 'key' مفتاح الجهاز، 'state' {nonce, links, fail}، 'uid' الحساب المفتوح (بيقراه الـ service worker)
let pushDb;
const openPushDb=()=>pushDb||=new Promise((res,rej)=>{
  const q=indexedDB.open('gchat-push',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('kv');
  q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);
});
async function kv(mode,op){
  const d=await openPushDb();
  return new Promise((res,rej)=>{const t=d.transaction('kv',mode),q=op(t.objectStore('kv'));t.oncomplete=()=>res(q.result);t.onerror=t.onabort=()=>rej(t.error);});
}
const kvGet=k=>kv('readonly',o=>o.get(k)),kvSet=(k,v)=>kv('readwrite',o=>v===null?o.delete(k):o.put(v,k));

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const utf8=t=>new TextEncoder().encode(t);
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const sha=async d=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',d))].map(x=>x.toString(16).padStart(2,'0')).join('');

// null = this browser cannot hold a device key. Other failures throw, so that a passing error
// never sends a device back to writing the old public list.
async function deviceKey(create){
  if(!window.crypto?.subtle||!window.indexedDB)return null;
  try{
    let keys=await kvGet('key');
    if(!keys&&create){
      const fresh=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
      try{await kv('readwrite',o=>o.add(fresh,'key'));}catch(e){if(e.name!=='ConstraintError')throw e;/* تبويب تاني سبق */}
      keys=await kvGet('key');
    }
    if(!keys)return null;
    const raw=await crypto.subtle.exportKey('raw',keys.publicKey);
    // الترتيب هنا لازم يطابق functions/device-auth.js
    const sign=async fields=>b64u(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,utf8(JSON.stringify(fields))));
    return {publicKey:b64u(raw),deviceId:await sha(raw),sign};
  }catch(e){
    if(e?.name==='NotSupportedError'||e?.name==='DataCloneError')return null;
    pushDb=undefined;   // نحاول نفتح التخزين من جديد المرة الجاية
    throw e;
  }
}

async function callServer(name,data){
  for(let i=0;;i++){
    try{return (await httpsCallable(functions,name,{timeout:15000})(data)).data;}
    catch(e){
      // resource-exhausted: السيرفر مشغول لحظياً، فنستنى أطول قبل ما نعيد
      const busy=/resource-exhausted/.test(e.code||'');
      if(i>=2||!(busy||/unavailable|internal|deadline-exceeded/.test(e.code||'')))throw e;
      await sleep((busy?5000:1000)+(busy?15000:2000)*i);
    }
  }
}

// يفك ربط الجهاز بكل الحسابات ما عدا keep. شغال من غير تسجيل دخول، ولو مفيش نت بيتعاد بعدين.
async function releaseLinks(keep){
  let st=await kvGet('state');
  const others=(st?.links||[]).filter(u=>u!==keep);
  if(!others.length)return;
  const dev=await deviceKey(false);
  if(!dev)return;
  let failed;
  for(const uid of others){
    try{for(let i=0;i<3;i++){
      const nonce=st.nonce||'';
      const signature=await dev.sign(['gchat:device:release:v1',FC.projectId,dev.deviceId,nonce,uid]);
      const res=await callServer('releaseDevice',{deviceId:dev.deviceId,publicKey:dev.publicKey,uid,nonce,signature});
      st={...st,nonce:res.nonce??st.nonce};
      if(res.status!=='conflict')st.links=st.links.filter(u=>u!==uid);
      await kvSet('state',st);
      if(res.status!=='conflict')break;
    }}catch(e){failed=e;}   // حساب فشل ما يوقفش الباقيين
  }
  if(failed)throw failed;
}

async function registerDevice(user,token){
  const dev=await deviceKey(true);
  if(!dev)return 'legacy';
  let st=await kvGet('state')||{};
  const tokenHash=await sha(utf8(token)),platform=window.GchatApp?(GchatApp.calls?'android-call':'android'):'web';
  // قبل الطلب: لو الرد ضاع، الخروج يعرف إن الجهاز ممكن يكون اتربط بالحساب ده
  st.links=[...new Set([...(st.links||[]),user.uid])];
  await kvSet('state',st);
  for(let i=0;i<3;i++){
    if(me?.uid!==user.uid)return 'gone';
    const nonce=st.nonce||'';
    const signature=await dev.sign(['gchat:device:register:v1',FC.projectId,dev.deviceId,nonce,user.uid,tokenHash,platform]);
    const res=await callServer('registerDevice',{deviceId:dev.deviceId,publicKey:dev.publicKey,nonce,token,platform,signature});
    if(res.status==='rate')return 'rate';
    st={...st,nonce:res.nonce};
    // أي رد غير conflict معناه إن السيرفر فصل الحسابات التانية عن الجهاز
    if(res.status!=='conflict')st.links=[user.uid];
    if(res.status==='ok')delete st.fail;
    await kvSet('state',st);
    if(res.status!=='conflict')return res.status;
  }
  return 'conflict';
}

async function getPushToken(){
  if(window.GchatApp)return GchatApp.getToken();
  await navigator.serviceWorker.register('/Gchat/firebase-messaging-sw.js');
  const reg=await navigator.serviceWorker.ready;
  return getToken(getMessaging(fbApp),{serviceWorkerRegistration:reg});
}
const dropToken=async()=>{if(window.GchatApp)await GchatApp.deleteToken();else await deleteToken(getMessaging(fbApp));};

// توكن مربوط بتسجيل قديم (مثلاً بعد مسح البيانات): نطلب توكن جديد، مرة واحدة، ومن غير حلقة
async function rotateToken(old){
  if(rotatedThisRun)return null;
  rotatedThisRun=true;
  const st=await kvGet('state')||{},hash=await sha(utf8(old));
  if(st.fail?.hash===hash&&Date.now()-st.fail.at<864e5)return null;
  await kvSet('state',{...st,fail:{hash,at:Date.now()}});   // لو الحفظ فشل ما بنكملش
  await dropToken();
  for(const wait of [2000,4000,8000]){
    await sleep(wait);
    const token=await getPushToken();
    if(token&&token!==old)return token;
  }
  return null;
}

// يقفل إشعارات الحساب على الجهاز نفسه فوراً، حتى من غير نت
async function forgetScreen(){
  try{await kvSet('uid',null);}catch(e){}
  try{
    const reg=await navigator.serviceWorker?.getRegistration('/Gchat/');
    (await reg?.getNotifications())?.forEach(n=>n.close());
  }catch(e){}
}

function notifBtn(text,onclick){
  const b=document.getElementById('notif-btn');
  b.style.display=text?'block':'none';
  b.textContent=text||'';b.onclick=onclick||null;b.disabled=!onclick;
}

async function setupFCM(){
  // تطبيق الأندرويد: الإذن والتسجيل من التطبيق نفسه (bridge.js)
  if(window.GchatApp){
    const p=GchatApp.permission();
    if(p==='granted')registerPush();
    else if(p==='denied')notifBtn(tr('🔕 الإشعارات مقفولة من إعدادات الموبايل'));
    else notifBtn(tr('🔔 تفعيل الإشعارات'),async()=>{await GchatApp.requestPermission();setupFCM();});
    return;
  }
  if(!('serviceWorker' in navigator)||!('Notification' in window)||!(await isSupported().catch(()=>false))){notifBtn('');return;}
  if(Notification.permission==='granted')registerPush();
  else if(Notification.permission==='denied')notifBtn(tr('🔕 الإشعارات مقفولة من إعدادات المتصفح'));
  // الإذن لازم يتطلب من ضغطة زر، المتصفح ممكن يتجاهل الطلب التلقائي
  else notifBtn(tr('🔔 تفعيل الإشعارات'),async()=>{await Notification.requestPermission();setupFCM();});
}

function registerPush(){
  const user=me;
  notifBtn(tr('⏳ جاري تفعيل الإشعارات...'));
  return pushSerial(async()=>{
    try{
      if(me?.uid!==user.uid)return;
      let token=await getPushToken();
      if(!token||me?.uid!==user.uid)return;
      pushToken=token;
      let status=await registerDevice(user,token);
      if(status==='rotate'){
        token=await rotateToken(token);
        if(token){pushToken=token;status=await registerDevice(user,token);}
      }
      if(status==='ok')registeredToken=token;
      if(status==='legacy'){await updateDoc(doc(db,'users',user.uid),{fcmTokens:arrayUnion(token)});status='ok';}
      if(me?.uid!==user.uid)return;
      if(status==='ok'||status==='rate')notifBtn('');
      else if(status==='limit')notifBtn(tr('⚠️ وصلت للحد الأقصى (20 جهاز). سجّل خروج من جهاز قديم واضغط هنا'),registerPush);
      else notifBtn(tr('⚠️ تعذر تفعيل الإشعارات، اضغط للمحاولة'),registerPush);
    }catch(err){
      console.warn('push',err.code||err.name);
      notifBtn(tr('⚠️ تعذر تفعيل الإشعارات، اضغط للمحاولة')+' ('+(err.code||String(err.message||err.name||'error').slice(0,60))+')',registerPush);
    }
  });
}

// قبل الخروج: الجهاز ده ما يستقبلش رسايل الحساب ده تاني
async function removePush(){
  const uid=me?.uid;
  await forgetScreen();
  return pushSerial(async()=>{
    // يتقرا هنا عشان لو التسجيل كان لسه شغال وقت الضغط على خروج
    const token=pushToken,registered=token&&token===registeredToken;pushToken=registeredToken=null;
    // توكن مش متسجل بالطريقة الجديدة: نشيله من القائمة القديمة زي الأول (من غير انتظار عشان ما يعطلش الخروج)
    if(token&&uid&&!registered)updateDoc(doc(db,'users',uid),{fcmTokens:arrayRemove(token)}).catch(e=>console.warn('push off',e.code||e.name));
    try{await releaseLinks(null);}catch(e){console.warn('push off',e.code||e.name);}
    if(token)await dropToken();
  });
}
// رجوع النت: نكمل أي فك ربط معلق، ولو فيه حساب مفتوح نسجله من جديد
window.addEventListener('online',()=>{pushSerial(()=>releaseLinks(me?.uid||null));if(me)setupFCM();});

// الضغط على الإشعار يفتح المحادثة نفسها
navigator.serviceWorker?.addEventListener('message',e=>{
  if(e.data?.type==='open-chat'&&me&&e.data.senderId)openChat(e.data.chatId,e.data.senderId);
});
// الأندرويد: ضغطة على إشعار والتطبيق شغال
window.GchatOpen=(cid,oid)=>{if(me&&(isGroupId(cid)||cid===gid(me.uid,oid)))openChat(cid,oid);};
async function openChatFromLink(){
  const p=new URLSearchParams(location.search),cid=p.get('chat'),oid=p.get('from');
  if(!cid||!oid)return;
  history.replaceState(null,'',location.pathname);
  if(isGroupId(cid)||cid===gid(me.uid,oid))openChat(cid,oid);
}

// ─── IN-APP ALERT (والتطبيق مفتوح قدامك) ──────────────────
function listenForNotifications(){
  if(!me) return;
  // نستمع للرسائل الجديدة على كل المحادثات
  const q = query(
    collection(db,'conversations'),
    where('members','array-contains', me.uid)
  );
  if(notifUnsub)notifUnsub();
  const seen={};
  notifUnsub=onSnapshot(q, async snap => {
    for(const change of snap.docChanges()){
      const before=seen[change.doc.id]||0;
      seen[change.doc.id]=change.doc.data()?.unreadCount?.[me?.uid]||0;
      if(change.type !== 'modified' || seen[change.doc.id]<=before) continue;
      const cv = change.doc.data();
      // لو فيه رسائل غير مقروءة ليا ومش في نفس المحادثة المفتوحة
      const unread = cv.unreadCount?.[me.uid] || 0;
      if(unread > 0 && change.doc.id !== chatId && cv.lastMsg && !isMuted(change.doc.id) && !inQuiet()){
        // الطرف الآخر
        const oid = cv.type==='group' ? change.doc.id : cv.members.find(m=>m!==me.uid);
        const senderName = cv.type==='group' ? cv.name : (await userOf(oid))?.name || tr('رسالة جديدة');
        // والتطبيق في الخلفية، الـ Service Worker هو اللي بيعرض الإشعار
        if(!document.hidden){
          // التطبيق مفتوح → toast بس
          toast(senderName, show(cv.lastMsg), gc(oid));
          snd('recv');
        }
      }
    }
  });
}

const COLORS=["#6c63ff","#ff6584","#fc8181","#f59e0b","#3b82f6","#ec4899","#10b981","#8b5cf6"];
const gc=uid=>COLORS[uid.charCodeAt(0)%COLORS.length];
const gl=name=>name?name.charAt(0).toUpperCase():"؟";
const gid=(a,b)=>[a,b].sort().join("_");
const isGroupId=cid=>String(cid).startsWith('g-');
const users={};   // ملفات الأعضاء المقروءة
async function userOf(uid){
  if(!users[uid]){const u=await getDoc(doc(db,'profiles',uid));if(u.exists())users[uid]=u.data();}
  return users[uid];
}
const PEOPLE_BLOCKED=()=>mySet.blocked||[];
const isMuted=cid=>(mySet.muted?.[cid]||0)>Date.now();
function inQuiet(now=new Date()){
  const q=mySet.quiet;if(!q?.on||q.from===q.to)return false;
  const t=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  return q.from<q.to?t>=q.from&&t<q.to:t>=q.from||t<q.to;
}
const avatar=(u,letter)=>safeUrl(u?.photo)?`<img src="${esc(safeUrl(u.photo))}" alt=""/>`:esc(letter);
const nameOf=uid=>uid===me.uid?tr('أنت'):users[uid]?.name||tr('عضو');
// كل نص جاي من مستخدم لازم يعدي على esc قبل ما يدخل innerHTML
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// روابط الملفات المقبولة: تخزين Firebase فقط
const safeUrl=u=>String(u||'').startsWith('https://firebasestorage.googleapis.com/')?String(u):'';
const cut=(t,n=200)=>{const a=Array.from(String(t||''));return a.length>n?a.slice(0,n).join('')+'…':a.join('');};
const expired=m=>!!m.expireAt&&m.expireAt.toMillis()<=Date.now();
const HIDDEN='⏱️ رسالة تختفي';
// ملخص الرسالة للرد والتثبيت (نص الرسالة المختفية ما يتنسخش)
const summary=m=>m.disappearAt?HIDDEN:m.type==='call'?'📞 مكالمة صوتية':m.type==='image'?'📷 صورة':m.type==='audio'?'🎤 رسالة صوتية':m.type==='file'?cut('📎 '+m.fileName):cut(m.text);

let me=null,chatId=null,otherUser=null,msgUnsub=null,cvUnsub=null;
let allCvs=[],pendImg=null,toastT=null;
let replyTo=null,ctxMsgId=null,ctxMsgData=null;
let chatData={},groupDraft=[];
let mySet={},setUnsub=null,editing=null,fwdMsg=null,msgLimit=100,hits=[],hitAt=0,subscribeMsgs=null;
const others=()=>(chatData.members||[]).filter(u=>u!==me.uid);
let mediaRecorder=null,audioChunks=[],voiceTimer=null,voiceSecs=0;
let disappearSecs=0,pinnedMsgId=null,pinnedMsgText='';
let typingTimeout=null,isTyping=false,typingUnsub=null;
let chatUnsub=null,notifUnsub=null,openSeq=0,shownMsgs=[],expiryT=null;

// ─── SOUND ────────────────────────────────────────────────
let actx;
function snd(type){
  try{
    if(!actx)actx=new(window.AudioContext||window.webkitAudioContext)();
    const o=actx.createOscillator(),g=actx.createGain();
    o.connect(g);g.connect(actx.destination);
    if(type==='send'){
      o.frequency.setValueAtTime(880,actx.currentTime);
      o.frequency.exponentialRampToValueAtTime(1200,actx.currentTime+.12);
      g.gain.setValueAtTime(.1,actx.currentTime);
      g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.15);
      o.start();o.stop(actx.currentTime+.15);
    }else{
      o.frequency.setValueAtTime(500,actx.currentTime);
      o.frequency.exponentialRampToValueAtTime(900,actx.currentTime+.1);
      g.gain.setValueAtTime(.15,actx.currentTime);
      g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.22);
      o.start();o.stop(actx.currentTime+.22);
    }
  }catch(e){}
}

// ─── TOAST ────────────────────────────────────────────────
function toast(name,msg,color){
  document.getElementById('t-av').textContent=gl(name);
  document.getElementById('t-av').style.cssText=`background:${color}33;color:${color};width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0`;
  document.getElementById('t-nm').textContent=name;
  document.getElementById('t-mg').textContent=msg;
  const t=document.getElementById('toast');
  t.classList.add('show');
  if(toastT)clearTimeout(toastT);
  toastT=setTimeout(()=>t.classList.remove('show'),4000);
  snd('receive');
}

// ─── AUTH ──────────────────────────────────────────────────
window.switchTab=tab=>{
  document.querySelectorAll('.tab-btn').forEach((b,i)=>b.classList.toggle('active',(i===0)===(tab==='login')));
  document.getElementById('login-form').style.display=tab==='login'?'block':'none';
  document.getElementById('register-form').style.display=tab==='register'?'block':'none';
  document.getElementById('auth-err').style.display='none';
};

const showErr=msg=>{const e=document.getElementById('auth-err');e.textContent=msg;e.style.display='block';};

window.doLogin=async()=>{
  const email=document.getElementById('l-email').value.trim(),pass=document.getElementById('l-pass').value;
  if(!email||!pass)return showErr(tr('أدخل البريد وكلمة المرور'));
  const btn=document.querySelector('#login-form .auth-btn');
  btn.disabled=true;btn.textContent=tr('جاري الدخول...');
  try{
    const c=await signInWithEmailAndPassword(auth,email,pass);
    if(!c.user.emailVerified){
      await signOut(auth);
      btn.disabled=false;btn.textContent=tr('دخول');
      showErr(tr('⚠️ لازم تأكد إيميلك الأول! افتح الرسالة اللي اتبعتلك واضغط على رابط التأكيد'));
      return;
    }
  }
  catch(e){showErr(tr('خطأ: ')+(e.code||e.message));btn.disabled=false;btn.textContent=tr('دخول');}
};

window.doForgotPassword=async()=>{
  const email=document.getElementById('l-email').value.trim();
  if(!email){showErr(tr('اكتب البريد الإلكتروني الأول ثم اضغط نسيت كلمة المرور'));return;}
  const btn=document.querySelector('button[onclick="doForgotPassword()"]');
  btn.textContent=tr('⏳ جاري الإرسال...');btn.disabled=true;
  try{
    await sendPasswordResetEmail(auth,email);
    document.getElementById('auth-err').style.background='rgba(0,168,132,0.12)';
    document.getElementById('auth-err').style.borderColor='rgba(0,168,132,0.3)';
    document.getElementById('auth-err').style.color='#34d399';
    showErr(tr('✅ تم إرسال رابط إعادة تعيين كلمة المرور على بريدك! تحقق من الـ Spam لو مش لاقيه'));
  }catch(e){
    showErr(e.code==='auth/user-not-found'?tr('⚠️ البريد الإلكتروني ده مش مسجل'):tr('خطأ: ')+e.message);
  }finally{btn.textContent=tr('🔑 نسيت كلمة المرور؟');btn.disabled=false;}
};

window.doRegister=async()=>{
  const name=document.getElementById('r-name').value.trim();
  const email=document.getElementById('r-email').value.trim().toLowerCase();
  const pass=document.getElementById('r-pass').value;
  if(!name||!email||!pass)return showErr(tr('اكمل كل البيانات'));
  if(pass.length<6)return showErr(tr('كلمة المرور 6 حروف على الأقل'));
  const btn=document.querySelector('#register-form .auth-btn');
  btn.disabled=true;btn.textContent=tr('جاري الإنشاء...');
  try{
    const c=await createUserWithEmailAndPassword(auth,email,pass);
    await updateProfile(c.user,{displayName:name});
    await setDoc(doc(db,'users',c.user.uid),{uid:c.user.uid,name,email,createdAt:serverTimestamp()});
    await sendEmailVerification(c.user);
    await signOut(auth);
    btn.disabled=false;btn.textContent=tr('إنشاء حساب');
    showErr(tr('✅ تم إنشاء الحساب! راجع إيميلك وأكد عنوانك قبل الدخول'));
    document.getElementById('auth-err').style.background='rgba(52,211,153,0.12)';
    document.getElementById('auth-err').style.borderColor='rgba(52,211,153,0.3)';
    document.getElementById('auth-err').style.color='#e53e3e';
    switchTab('login');
  }catch(e){showErr(tr('خطأ: ')+(e.code||e.message));btn.disabled=false;btn.textContent=tr('إنشاء حساب');}
};

window.resendVerification=async()=>{
  const email=document.getElementById('l-email').value.trim(),pass=document.getElementById('l-pass').value;
  if(!email||!pass){showErr(tr('أدخل البريد وكلمة المرور الأول'));return;}
  try{
    const c=await signInWithEmailAndPassword(auth,email,pass);
    if(c.user.emailVerified){showErr(tr('✅ إيميلك متأكد بالفعل! يمكنك الدخول'));return;}
    await sendEmailVerification(c.user);
    await signOut(auth);
    const e=document.getElementById('auth-err');
    e.textContent=tr('📧 تم إرسال رسالة تأكيد جديدة! راجع الإيميل');
    e.style.display='block';e.style.background='rgba(52,211,153,0.12)';
    e.style.borderColor='rgba(52,211,153,0.3)';e.style.color='#e53e3e';
  }catch(e){showErr(tr('خطأ: ')+(e.code||e.message));}
};

// ─── USER MENU ─────────────────────────────────────────────
window.toggleUserMenu=()=>{
  const menu=document.getElementById('user-menu');
  menu.classList.toggle('open');
};
document.addEventListener('click',e=>{
  if(!e.target.closest('#my-av'))document.getElementById('user-menu')?.classList.remove('open');
});

// ─── CHANGE PASSWORD ───────────────────────────────────────
window.openChangePwd=()=>{
  document.getElementById('pwd-modal').classList.add('show');
  document.getElementById('pwd-old').value='';
  document.getElementById('pwd-new').value='';
  document.getElementById('pwd-confirm').value='';
  document.getElementById('pwd-err').style.display='none';
  document.getElementById('pwd-ok').style.display='none';
};
window.closeChangePwd=()=>document.getElementById('pwd-modal').classList.remove('show');

window.doChangePwd=async()=>{
  const oldPass=document.getElementById('pwd-old').value;
  const newPass=document.getElementById('pwd-new').value;
  const confirm=document.getElementById('pwd-confirm').value;
  const errEl=document.getElementById('pwd-err');
  const okEl=document.getElementById('pwd-ok');
  errEl.style.display='none';okEl.style.display='none';

  if(!oldPass||!newPass||!confirm){errEl.textContent=tr('اكمل كل الحقول');errEl.style.display='block';return;}
  if(newPass.length<6){errEl.textContent=tr('كلمة المرور الجديدة 6 حروف على الأقل');errEl.style.display='block';return;}
  if(newPass!==confirm){errEl.textContent=tr('كلمة المرور الجديدة مش متطابقة');errEl.style.display='block';return;}

  try{
    const {EmailAuthProvider,reauthenticateWithCredential,updatePassword}=await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');
    const cred=EmailAuthProvider.credential(me.email,oldPass);
    await reauthenticateWithCredential(me,cred);
    await updatePassword(me,newPass);
    // السيرفر بيوقف إشعارات الجلسات الأقدم من تغيير كلمة المرور، فنجدد جلسة الجهاز ده
    try{await reauthenticateWithCredential(me,EmailAuthProvider.credential(me.email,newPass));setupFCM();}catch(e){console.warn('reauth',e.code);}
    okEl.textContent=tr('✅ تم تغيير كلمة المرور بنجاح!');
    okEl.style.display='block';
    setTimeout(()=>closeChangePwd(),2000);
  }catch(e){
    if(e.code==='auth/wrong-password')errEl.textContent=tr('كلمة المرور الحالية غلط');
    else if(e.code==='auth/too-many-requests')errEl.textContent=tr('حاول تاني بعد شوية');
    else errEl.textContent=tr('خطأ: ')+(e.code||e.message);
    errEl.style.display='block';
  }
};

window.doLogout=async()=>{leaveCall();await Promise.race([removePush(),new Promise(r=>setTimeout(r,4000))]);await signOut(auth);};

// يصلّح ملف المستخدم لو ناقص أو البريد متسجل بحروف كبيرة (البحث بالبريد بيكون بحروف صغيرة)
async function healProfile(user){
  const r=doc(db,'users',user.uid),s=await getDoc(r);
  if(!s.exists())await setDoc(r,{uid:user.uid,name:cut(user.displayName||user.email.split('@')[0],60),email:user.email,createdAt:serverTimestamp()});
  else if(s.data().email!==user.email)await updateDoc(r,{email:user.email});
  if(me?.uid===user.uid)showMyAvatar(s.data());
}
// صورتي في الدايرة اللي فوق، ولو مفيش صورة يفضل أول حرف
function showMyAvatar(profile){
  document.getElementById('my-av-l').innerHTML=avatar(profile,gl(me.displayName||me.email));
}

function stopSession(){
  leaveCall();incomingUnsub?.();incomingUnsub=null;
  if(cvUnsub){cvUnsub();cvUnsub=null;}
  if(notifUnsub){notifUnsub();notifUnsub=null;}
  if(chatId)closeChat();
  if(setUnsub){setUnsub();setUnsub=null;}mySet={};
  ['fwd-modal','profile-modal','set-modal'].forEach(closeModal);
  allCvs=[];window._msgs={};
  Object.keys(users).forEach(k=>delete users[k]);
  ['group-modal','chat-modal','ask-modal'].forEach(closeModal);
  document.getElementById('contacts').innerHTML='';
  document.getElementById('msgs').innerHTML='';
}

onAuthStateChanged(auth,async user=>{
  if(user&&user.emailVerified){
    me=user;
    document.getElementById('auth-screen').style.display='none';
    const appEl=document.getElementById('app');
    appEl.style.display='flex';appEl.style.flex='1';
    appEl.style.overflow='hidden';
    document.getElementById('my-av-l').textContent=gl(user.displayName||user.email);
    checkPerms();
    healProfile(user).catch(e=>console.warn('profile',e));
    kvSet('uid',user.uid).catch(()=>{});
    pushSerial(()=>releaseLinks(user.uid));   // ربط قديم لحساب تاني على نفس الجهاز
    loadSettings();
    loadCvs();
    setupFCM();
    listenForNotifications();
    listenForCalls(); GchatAnswerCall();
    openChatFromLink();
  }else{
    stopSession();
    me=null;
    forgetScreen();
    pushSerial(()=>releaseLinks(null));
    document.getElementById('auth-screen').style.display='flex';
    document.getElementById('app').style.display='none';
  }
});

// ─── CONVERSATIONS ─────────────────────────────────────────
function loadCvs(){
  if(cvUnsub)cvUnsub();
  const q=query(collection(db,'conversations'),where('members','array-contains',me.uid));
  cvUnsub=onSnapshot(q,async snap=>{
    const cvs=[];
    for(const d of snap.docs){
      const data=d.data();
      if(data.type==='group'){cvs.push({id:d.id,...data,ou:{uid:d.id,name:data.name,email:'',group:true}});}
      else{
        const ou=await userOf(data.members.find(m=>m!==me.uid));
        if(ou)cvs.push({id:d.id,...data,ou});
      }
      fetchDelivered(d.id,data);
    }
    cvs.sort((a,b)=>(b.lastTime?.seconds||0)-(a.lastTime?.seconds||0));
    allCvs=cvs;renderCvs(cvs);
  });
}

function renderCvs(cvs){
  const el=document.getElementById('contacts');
  // محادثة «اتحذفت عندي» تفضل مخفية لحد ما توصل رسالة جديدة
  cvs=cvs.filter(c=>!(c.lastTime&&c.hiddenPreview?.[me.uid]===`gone:${c.lastTime.toMillis()}`));
  if(!cvs.length){el.innerHTML=`<div style="text-align:center;padding:28px;color:var(--muted);font-size:13px">${tr('لا توجد محادثات')}<br><small>${tr('ابدأ محادثة جديدة 👆')}</small></div>`;return;}
  el.innerHTML=cvs.map(c=>{
    const u=c.ou,color=gc(u.uid),time=c.lastTime?fmt(c.lastTime.toDate()):'';
    // unread = messages from other user that I haven't read
    const unread=c.unreadCount?.[me.uid]||0;
    const hasUnread=unread>0&&chatId!==c.id;
    return`<div class="ci ${chatId===c.id?'active':''}" data-cid="${esc(c.id)}" data-uid="${esc(u.uid)}">
      <div class="ci-av" style="background:${color}22;border:2px solid ${color}44;color:${color}">${u.group?'👥':avatar(u,gl(u.name))}<div class="ci-dot"></div></div>
      <div class="ci-info">
        <div class="ci-name" style="${hasUnread?'font-weight:900':''}">${esc(u.name)}</div>
        <div class="ci-prev" style="${hasUnread?'color:var(--text);font-weight:600':''}">${esc(c.hiddenPreview?.[me.uid]&&c.hiddenPreview[me.uid]===c.lastTime?.toMillis()?'':show(c.lastMsg)||tr('ابدأ المحادثة...'))}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0">
        <div class="ci-time">${isMuted(c.id)?'<span class="ci-mute">🔕</span> ':''}${time}</div>
        <div class="ci-badge ${hasUnread?'show':''}">${unread>99?'99+':unread}</div>
      </div>
    </div>`;
  }).join('');
}

window.filterC=q=>renderCvs(allCvs.filter(c=>String(c.ou.name||'').includes(q)||String(c.ou.username||'').includes(q.replace(/^@/,'').toLowerCase())));
// ضغطة مطوّلة (أو كليك يمين) على محادثة في القائمة = خيارات الحذف
let holdTimer=null,held=false,holdAt=null;
const contactsEl=document.getElementById('contacts');
const endHold=()=>{clearTimeout(holdTimer);holdTimer=null;};
async function listMenu(cid){
  const c=allCvs.find(x=>x.id===cid);
  if(!c||askDone)return;
  const group=c.ou.group,leave=group&&c.admin!==me.uid;
  const label=leave?tr('🚪 الخروج من المجموعة'):group?tr('🗑️ حذف المجموعة للجميع'):tr('🗑️ حذف المحادثة عند الطرفين');
  const pick=await ask(c.ou.name,'',[{label:tr('حذف المحادثة عندي بس'),value:'mine'},{label,value:'yes',danger:true}]);
  if(!pick)return;
  if(pick==='mine')return removeForMe(cid);
  const text=leave?tr('مش هتشوف رسائلها بعد كده.'):group?tr('كل الرسائل والملفات هتتمسح عند كل الأعضاء ومفيش استرجاع.'):tr('كل الرسائل والملفات هتتمسح عندك وعند الطرف التاني ومفيش استرجاع.');
  const title=leave?tr('الخروج من المجموعة؟'):group?tr('حذف المجموعة؟'):tr('حذف المحادثة؟');
  if(!await ask(title,text,[{label:leave?tr('خروج'):tr('حذف نهائي'),value:'yes',danger:true}]))return;
  if(!leave||!c.members.some(u=>u!==me.uid))return deleteWholeChat(cid);
  try{
    if(chatId===cid)stopChatListeners();
    await updateDoc(doc(db,'conversations',cid),{members:arrayRemove(me.uid)});
    if(chatId===cid)goBack();
  }catch(e){console.warn('leave',e.code);showNotif(tr('تعذر الخروج من المجموعة'),'error');}
}
function fireHold(row){endHold();held=true;listMenu(row.dataset.cid);}
contactsEl.addEventListener('pointerdown',e=>{
  held=false;endHold();
  const row=e.target.closest('.ci');
  if(!row||e.button!==0)return;
  holdAt=[e.clientX,e.clientY];
  holdTimer=setTimeout(()=>fireHold(row),500);
});
contactsEl.addEventListener('pointermove',e=>{if(holdTimer&&Math.hypot(e.clientX-holdAt[0],e.clientY-holdAt[1])>10)endHold();});
['pointerup','pointercancel','pointerleave','scroll'].forEach(n=>contactsEl.addEventListener(n,endHold));
contactsEl.addEventListener('contextmenu',e=>{
  const row=e.target.closest('.ci');
  if(!row)return;
  e.preventDefault();
  if(!held)fireHold(row);
});
contactsEl.addEventListener('click',e=>{
  if(held){held=false;return;}
  const row=e.target.closest('.ci');
  if(row)openChat(row.dataset.cid,row.dataset.uid);
});

// ─── OPEN CHAT ─────────────────────────────────────────────
// كل حاجة تخص المحادثة السابقة (مسودة، رد، صورة، تسجيل) تتمسح عشان ما تروحش لشخص تاني
function resetComposer(){
  endAfter();cancelVoice();closeSearch(true);pendImg=null;replyTo=null;editing=null;msgLimit=100;ctxMsgId=null;ctxMsgData=null;
  document.getElementById('img-prev-wrap').classList.remove('show');
  document.getElementById('reply-bar').classList.remove('show');
  document.getElementById('ctx-menu').classList.remove('show');
  document.getElementById('react-picker').classList.remove('show');
  const t=document.getElementById('txt');t.value='';t.style.height='';syncComposer();
  if(isTyping&&chatId&&me){
    isTyping=false;clearTimeout(typingTimeout);
    setDoc(doc(db,'conversations',chatId,'typing',me.uid),{isTyping:false}).catch(()=>{});
  }
}
function stopChatListeners(){
  if(msgUnsub){msgUnsub();msgUnsub=null;}
  if(typingUnsub){typingUnsub();typingUnsub=null;}
  if(chatUnsub){chatUnsub();chatUnsub=null;}
  clearTimeout(expiryT);shownMsgs=[];
}

function messagesQuery(cid,cv,n){
  // في المجموعة كل واحد بيشوف من وقت ما انضم (والقواعد بتفرض ده)
  const since=isGroupId(cid)?[where('time','>=',cv.joinedAt[me.uid])]:[];
  return query(collection(db,'conversations',cid,'messages'),...since,orderBy('time','asc'),limitToLast(n));
}
function setHeader(name,sub,color,letter,photo){
  document.getElementById('ch-av-l').innerHTML=avatar(photo?{photo}:null,letter);
  const chav=document.getElementById('ch-av');
  chav.style.background=`${color}22`;chav.style.border=`2px solid ${color}55`;chav.style.color=color;
  document.getElementById('ch-nm').textContent=name;
  document.getElementById('ch-st').textContent=sub;
}
async function showGroupHeader(cid){
  await Promise.all(chatData.members.map(userOf));
  if(cid!==chatId)return;
  otherUser={uid:cid,name:chatData.name,group:true};
  setHeader(chatData.name,chatData.members.map(nameOf).join(SEP),gc(cid.slice(2)),'👥');
  showMsgs();
}
// المحادثة اتمسحت أو خرجت من المجموعة وهي مفتوحة
function chatGone(cid){
  if(cid!==chatId)return;
  closeModal('chat-modal');goBack();showNotif(tr('المحادثة دي ما بقتش متاحة'),'info');
}

window.openChat=async(cid,oid)=>{
  const seq=++openSeq,group=isGroupId(cid);
  if(cid!==chatId)resetComposer();
  stopChatListeners();
  chatId=cid;otherUser=null;window._msgs={};chatData={};
  // ما نسيبش إعدادات المحادثة اللي قبلها لحد ما الجديدة تتحمل
  const known=allCvs.find(c=>c.id===cid);
  disappearSecs=known?.disappearAfter||0;pinnedMsgId=known?.pinnedMsgId||null;pinnedMsgText=known?.pinnedMsgText||'';
  updateDisappearBtn();renderPinned();
  document.getElementById('msgs').innerHTML='';
  document.getElementById('typing-bar').textContent='';
  let cv,other;
  try{
    cv=(await getDoc(doc(db,'conversations',cid))).data();
    if(!group)other=await userOf(oid);
  }catch(e){console.warn('open',e.code||e.name);}
  if(seq!==openSeq)return; // المستخدم فتح محادثة تانية في الأثناء
  if(!cv||(!group&&!other)){chatId=null;return;}
  chatData=cv;
  if(group){await showGroupHeader(cid);if(seq!==openSeq)return;}
  else{
    // الصورة والنبذة ممكن يكونوا اتغيروا من آخر مرة
    try{const fresh=(await getDoc(doc(db,'profiles',oid))).data();if(fresh){
      other=users[oid]=fresh;
      // صورة أو اسم اتغيروا يظهروا في القايمة كمان
      const item=allCvs.find(c=>c.id===cid);
      if(item){item.ou=fresh;renderCvs(allCvs);}
    }}catch(e){}
    if(seq!==openSeq)return;
    otherUser=other;setHeader(other.name,other.username?'\u2066@'+other.username+'\u2069':other.about||'',gc(oid),gl(other.name),other.photo);
  }
  applyBlocked();
  document.getElementById('call-btn').style.display=group?'none':'';
  document.getElementById('empty').style.display='none';
  const ac=document.getElementById('active-chat');
  ac.style.display='flex';
  if(window.innerWidth<=640){
    document.getElementById('sidebar').classList.add('hidden');
    document.getElementById('chat-area').classList.add('show');
    if(!history.state?.chat)history.pushState({chat:true},'');
  }

  // إعدادات المحادثة لحظياً: الأعضاء والاختفاء والتثبيت وعداد غير المقروء
  chatUnsub=onSnapshot(doc(db,'conversations',cid),snap=>{
    const next=snap.data();
    if(!next||!next.members.includes(me.uid)){chatGone(cid);return;}
    const changed=group&&(next.name!==chatData.name||next.members.join()!==chatData.members.join());
    chatData=next;
    if(changed)showGroupHeader(cid);
    disappearSecs=next.disappearAfter||0;updateDisappearBtn();
    pinnedMsgId=next.pinnedMsgId||null;pinnedMsgText=next.pinnedMsgText||'';renderPinned();
    clearUnread(cid,next);
  },()=>chatGone(cid));

  // typing listener
  const bar=document.getElementById('typing-bar');
  typingUnsub=group
    ?onSnapshot(collection(db,'conversations',cid,'typing'),snap=>{
        const who=snap.docs.filter(d=>d.id!==me.uid&&d.data().isTyping).map(d=>nameOf(d.id));
        bar.textContent=who.length?`${who.join(SEP)} ${tr('يكتب...')}`:'';
      },()=>{})
    :onSnapshot(doc(db,'conversations',cid,'typing',oid),snap=>{
        bar.textContent=snap.data()?.isTyping?`${otherUser.name} ${tr('يكتب...')}`:'';
      },()=>{});

  let lastId=null;
  subscribeMsgs=()=>{if(msgUnsub)msgUnsub();msgUnsub=onSnapshot(messagesQuery(cid,cv,msgLimit),snap=>{
    const msgs=snap.docs.map(d=>({id:d.id,...d.data()}));
    const last=msgs[msgs.length-1];
    if(!isMuted(cid)&&!inQuiet()&&lastId&&last&&last.id!==lastId&&last.senderId!==me.uid&&snap.docChanges().some(c=>c.type==='added'&&c.doc.id===last.id))
      toast(group?`${nameOf(last.senderId)} - ${chatData.name}`:otherUser.name,show(summary(last)),gc(last.senderId));
    lastId=last?last.id:null;
    shownMsgs=msgs;
    showMsgs();
    markDelivered(cid,msgs);
    markRead();
    if(document.getElementById('srch-bar').classList.contains('show'))runSearch(true);
  },()=>{});};
  subscribeMsgs();
};

function clearUnread(cid,cv){
  if(!document.hidden&&cv.unreadCount?.[me.uid]>0)
    updateDoc(doc(db,'conversations',cid),{[`unreadCount.${me.uid}`]:0}).catch(()=>{});
}
// tr("وصلت"): التطبيق استلم الرسالة، حتى لو المحادثة مش مفتوحة
function markDelivered(cid,msgs){
  msgs.filter(m=>m.senderId!==me.uid&&m.time&&!m.deliveredTo?.includes(me.uid)&&!m.readBy?.includes(me.uid)&&!expired(m)).forEach(m=>{
    updateDoc(doc(db,'conversations',cid,'messages',m.id),{deliveredTo:arrayUnion(me.uid)}).catch(()=>{});
  });
}
const deliveredSeen={};
async function fetchDelivered(cid,cv){
  const unread=cv.unreadCount?.[me.uid]||0,key=`${unread}:${cv.lastTime?.toMillis?.()}`;
  if(!unread||deliveredSeen[cid]===key)return;
  deliveredSeen[cid]=key;
  try{
    const snap=await getDocs(messagesQuery(cid,cv,Math.min(unread,100)));
    markDelivered(cid,snap.docs.map(d=>({id:d.id,...d.data()})));
  }catch(e){delete deliveredSeen[cid];}
}
// tr("اتقرت") بس لو التطبيق قدامك فعلاً
function markRead(){
  if(document.hidden||!chatId||!me||mySet.hideRead)return;
  shownMsgs.filter(m=>m.senderId!==me.uid&&!m.readBy?.includes(me.uid)&&!expired(m)).forEach(m=>{
    updateDoc(doc(db,'conversations',chatId,'messages',m.id),{readBy:arrayUnion(me.uid)}).catch(()=>{});
  });
}
document.addEventListener('visibilitychange',async()=>{
  if(document.hidden||!chatId||!me)return;
  markRead();showMsgs();
  const cid=chatId,cv=(await getDoc(doc(db,'conversations',cid))).data();
  if(cv&&cid===chatId)clearUnread(cid,cv);
});

// يعرض الرسائل ويخفي المنتهية في وقتها (الحذف الفعلي من السيرفر)
function showMsgs(){
  clearTimeout(expiryT);
  const visible=shownMsgs.filter(m=>!expired(m)&&!m.hiddenFor?.includes(me.uid));
  renderMsgs(visible);
  // رسالة مثبتة حذفتها "عندي بس" ما تفضلش ظاهرة في شريط التثبيت
  if(pinnedMsgId&&shownMsgs.some(m=>m.id===pinnedMsgId&&m.hiddenFor?.includes(me.uid)))document.getElementById('pinned-bar').classList.remove('show');
  const next=Math.min(...shownMsgs.filter(m=>m.expireAt&&!expired(m)).map(m=>m.expireAt.toMillis()));
  if(isFinite(next))expiryT=setTimeout(showMsgs,Math.min(next-Date.now()+100,2**31-1));
}

// ─── RENDER MESSAGES ───────────────────────────────────────
function renderMsgs(msgs){
  const wrap=document.getElementById('msgs');
  setupCtxMsgData(msgs);
  if(!msgs.length){wrap.innerHTML=`<div style="text-align:center;padding:28px;color:var(--muted);font-size:13px">${tr('ابدأ المحادثة! 👋')}</div>`;return;}
  // لو بتقرا رسائل قديمة، تحديث العلامات ما يرجعكش لآخر المحادثة
  const oldTop=wrap.scrollTop,nearEnd=wrap.scrollHeight-oldTop-wrap.clientHeight<120;
  const shown=new Set([...wrap.querySelectorAll('.mrow[data-id]')].map(r=>r.dataset.id));
  const last=msgs[msgs.length-1],sentNow=shown.size&&!shown.has(last.id)&&last.senderId===me.uid;
  let day='';
  wrap.innerHTML=msgs.map(m=>{
    const date=m.time?m.time.toDate():new Date();
    let sep='';
    if(date.toDateString()!==day){day=date.toDateString();sep=`<div class="day-sep">${dayLabel(date)}</div>`;}
    const fresh=shown.size&&!shown.has(m.id)?' new':'';
    if(m.deleted)return sep+`<div class="mrow ${m.senderId===me.uid?'me':'them'}" data-id="${esc(m.id)}">
      <div data-msg="${esc(m.id)}" oncontextmenu="showCtx(event,this.dataset.msg)" ontouchstart="touchCtx(event,this.dataset.msg)" style="font-size:12px;color:var(--muted);font-style:italic;padding:4px 10px">${tr('🚫 تم حذف هذه الرسالة')}</div></div>`;

    const isMe=m.senderId===me.uid,time=fmtClock(date);
    const color=gc(m.senderId);
    const letter=isMe?gl(me.displayName||me.email):gl(users[m.senderId]?.name);
    const who=!isMe&&otherUser?.group?`<div class="sender" style="color:${color}">${esc(nameOf(m.senderId))}</div>`:'';
    const av=`<div class="mav" style="background:${color}22;color:${color}">${avatar(users[m.senderId],letter)}</div>`;
    const id=esc(m.id),mb=`id="msg-${id}" data-msg="${id}" oncontextmenu="showCtx(event,this.dataset.msg)" ontouchstart="touchCtx(event,this.dataset.msg)"`;

    // ✓ اترسلت · ✓✓ باهتين وصلت · ✓✓ واضحين اتقرت
    let tickHtml='';
    if(isMe){
      // في المجموعة العلامة تتغير لما كل الأعضاء (الموجودين وقت الإرسال) يستلموا أو يقروا
      const to=others().filter(u=>!otherUser?.group||!m.time||chatData.joinedAt?.[u]?.toMillis()<=m.time.toMillis());
      const all=f=>to.length>0&&to.every(f);
      const st=!mySet.hideRead&&all(u=>m.readBy?.includes(u))?'read':all(u=>m.deliveredTo?.includes(u)||m.readBy?.includes(u))?'delivered':m.time?'sent':'pending';
      tickHtml=tick(st);
    }

    // disappear badge
    let disapHtml='';
    if(m.disappearAt){
      const left=Math.max(0,Math.round((m.disappearAt.toDate()-new Date())/1000));
      if(left>0)disapHtml=`<span class="disappear-badge">⏱️${fmtSecs(left)}</span>`;
    }

        const te=`<span class="msg-meta">${m.editedAt?`<span class="edited">${tr('معدّلة')}</span>`:''}${disapHtml}<span style="unicode-bidi:plaintext">${time}</span>${tickHtml}</span>`;
    // reply ref
    let replyHtml=m.forwarded?`<div class="fwd-tag">${tr('↪️ رسالة موجّهة')}</div>`:'';
    if(m.replyTo){
      replyHtml+=`<div class="reply-ref" data-act="goto" data-target="${esc(m.replyTo.id)}">
        <b>${esc(m.replyTo.senderName)}</b><br>${esc(show(m.replyTo.text||'📷 صورة'))}
      </div>`;
    }

    // reactions
    let reactHtml='';
    if(m.reactions&&Object.keys(m.reactions).length){
      const counts={};
      Object.values(m.reactions).filter(Boolean).forEach(e=>{counts[e]=(counts[e]||0)+1;});
      reactHtml=`<div class="reactions">${Object.entries(counts).map(([e,c])=>`<span class="react-badge" data-act="react" data-target="${id}" data-emoji="${esc(e)}">${esc(e)}<span>${c}</span></span>`).join('')}</div>`;
    }

    let bubble='';
    if(m.type==='call'){
      const missed=m.outcome!=='answered';
      const label={answered:isMe?'مكالمة صادرة':'مكالمة واردة',missed:isMe?'لم يتم الرد':'مكالمة فائتة',declined:'مكالمة مرفوضة',busy:isMe?'كان في مكالمة تانية':'مكالمة فائتة'}[m.outcome]||'مكالمة صوتية';
      bubble=`<div class="mb" ${mb}><button class="call-row" data-act="callback" title="${tr('اتصل تاني')}">${missed?'📵':'📞'} <b>${tr(label)}</b>${m.outcome==='answered'?`<span>${fmtSecs(Number(m.duration)||0)}</span>`:''}</button>${te}</div>`;
    }else if(m.type==='image'){
      bubble=`<div class="mb mimg-b" ${mb}>${who}${replyHtml}<img class="mimg" src="${esc(safeUrl(m.imageUrl))}" data-act="zoom" loading="lazy"/>${te}</div>`;
    }else if(m.type==='file'){
      const ext=m.fileName?.split('.').pop().toLowerCase()||'';
      const icons={pdf:'📄',doc:'📝',docx:'📝',xls:'📊',xlsx:'📊',zip:'🗜️',rar:'🗜️',mp4:'🎬',mp3:'🎵',txt:'📃'};
      const ico=icons[ext]||'📎';
      bubble=`<div class="mb" ${mb}>
        ${who}${replyHtml}
        <div class="file-msg">
          <div class="file-icon">${ico}</div>
          <div class="file-info">
            <div class="file-name">${esc(m.fileName||tr('ملف'))}</div>
            <div class="file-size">${fmtSize(m.fileSize||0)}</div>
            <button class="file-dl" data-act="download" data-target="${id}">${tr('⬇️ تحميل')}</button>
          </div>
        </div>${te}</div>`;
  }else if(m.type==='audio'){
      bubble=`<div class="mb audio-bubble" ${mb}>
        ${who}${replyHtml}
        <div class="audio-msg">
          <button class="audio-play" data-act="play" data-target="${id}">▶</button>
          <div style="flex:1;display:flex;flex-direction:column;gap:2px">
            <div class="audio-wave"><svg width="100%" height="28" viewBox="0 0 120 28">${genWave()}</svg></div>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="audio-dur">${fmtSecs(Number(m.duration)||0)}</span>
              ${te}
            </div>
          </div>
        </div></div>`;
    }else{
      const big=/^(?:\p{Extended_Pictographic}|\uFE0F|\u200D){1,8}$/u.test(m.text||'')?' big':'';
      bubble=`<div class="mb" ${mb}>${who}${replyHtml}<div class="mtext${big}" dir="auto">${esc(m.text)}</div>${te}</div>`;
    }

    return sep+`<div class="mrow ${isMe?'me':'them'}${fresh}" data-id="${id}">
      ${!isMe?av:''}
      <div style="display:flex;flex-direction:column;align-items:${isMe?'flex-end':'flex-start'};flex:1;min-width:0;position:relative;">
        <div class="hover-reacts">
          <button class="hr-btn" data-act="react" data-target="${id}" data-emoji="❤️">❤️</button>
          <button class="hr-btn" data-act="react" data-target="${id}" data-emoji="😂">😂</button>
          <button class="hr-btn" data-act="react" data-target="${id}" data-emoji="👍">👍</button>
          <button class="hr-btn" data-act="react" data-target="${id}" data-emoji="🔥">🔥</button>
          <button class="hr-btn" data-act="react" data-target="${id}" data-emoji="😮">😮</button>
        </div>
        ${bubble}${reactHtml}
      </div>
    </div>`;
  }).join('');
  wrap.scrollTop=nearEnd||sentNow||!shown.size?wrap.scrollHeight:oldTop;
}
// أزرار الرسائل: البيانات بتتقري من الرسالة نفسها، مش مكتوبة جوه كود في الصفحة
document.getElementById('msgs').addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(!el)return;
  const {act,target,emoji}=el.dataset,m=window._msgs?.[target];
  if(act==='goto')scrollToMsg(target);
  else if(act==='react')toggleReact(target,emoji);
  else if(act==='callback')startCall();
  else if(act==='zoom')openLbox(el.getAttribute('src'));
  else if(act==='play'&&safeUrl(m?.audioUrl))playAudio(safeUrl(m.audioUrl),el);
  else if(act==='download'&&safeUrl(m?.fileUrl))downloadFile(safeUrl(m.fileUrl),m.fileName||'file');
});

function setupCtxMsgData(msgs){
  window._msgs=msgs.reduce((a,m)=>{a[m.id]=m;return a;},{});
}

function genWave(){
  const bars=20;let s='';
  for(let i=0;i<bars;i++){
    const h=4+Math.random()*20,y=(28-h)/2;
    s+=`<rect x="${i*6}" y="${y}" width="3" height="${h}" rx="2" fill="rgba(255,255,255,0.4)"/>`;
  }
  return s;
}

function fmtSecs(s){return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;}

// ─── AUDIO PLAYBACK ─────────────────────────────────────────
let currentAudio=null,currentBtn=null;
window.playAudio=(url,btn)=>{
  if(currentAudio&&!currentAudio.paused){
    currentAudio.pause();currentBtn.textContent='▶';
    if(currentBtn===btn)return;
  }
  currentAudio=new Audio(url);
  currentBtn=btn;btn.textContent='⏸';
  currentAudio.play();
  currentAudio.onended=()=>{btn.textContent='▶';};
};

// ─── CONTEXT MENU ──────────────────────────────────────────
let touchHold=null;
window.showCtx=(e,msgId)=>{
  e.preventDefault();
  ctxMsgId=msgId;
  ctxMsgData=window._msgs?.[msgId];
  const menu=document.getElementById('ctx-menu');
  menu.style.top=Math.min(e.clientY,window.innerHeight-330)+'px';
  menu.style.left=Math.min(e.clientX,window.innerWidth-180)+'px';
  menu.querySelectorAll('.live-only').forEach(i=>i.style.display=ctxMsgData?.deleted?'none':'');
  const m=ctxMsgData;
  if(m&&!m.deleted){
    if(m.type!=='text'||m.disappearAt)document.getElementById('ctx-copy').style.display='none';
    if(!canEdit(m))document.getElementById('ctx-edit').style.display='none';
    if(m.disappearAt||m.type==='call')document.getElementById('ctx-fwd').style.display='none';
  }
  menu.classList.add('show');
};
window.touchCtx=(e,msgId)=>{
  touchHold=setTimeout(()=>showCtx({clientX:e.touches[0].clientX,clientY:e.touches[0].clientY,preventDefault:()=>{}},msgId),500);
};
['touchend','touchmove','touchcancel'].forEach(t=>document.addEventListener(t,()=>clearTimeout(touchHold),{passive:true}));
document.addEventListener('click',e=>{
  if(!e.target.closest('#ctx-menu'))document.getElementById('ctx-menu').classList.remove('show');
  if(!e.target.closest('#react-picker')&&!e.target.closest('.ctx-item'))document.getElementById('react-picker').classList.remove('show');
});

window.ctxReply=()=>{
  document.getElementById('ctx-menu').classList.remove('show');
  if(!ctxMsgData)return;
  replyTo={id:ctxMsgId,text:summary(ctxMsgData),senderName:nameOf(ctxMsgData.senderId)};
  document.getElementById('reply-name').textContent=replyTo.senderName;
  document.getElementById('reply-text').textContent=show(replyTo.text);
  document.getElementById('reply-bar').classList.add('show');
  document.getElementById('txt').focus();
};

// ─── نسخ وتعديل وإعادة توجيه ───────────────────────────────
const EDIT_MS=15*60000;
function canEdit(m){return m.senderId===me.uid&&m.type==='text'&&!m.deleted&&!m.disappearAt&&!!m.time&&Date.now()-m.time.toMillis()<EDIT_MS;}
const hideCtx=()=>document.getElementById('ctx-menu').classList.remove('show');
window.ctxCopy=async()=>{
  hideCtx();if(!ctxMsgData?.text)return;
  try{await navigator.clipboard.writeText(ctxMsgData.text);}
  catch(e){   // WebView قديم
    const a=document.createElement('textarea');a.value=ctxMsgData.text;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove();
  }
  showNotif(tr('اتنسخت'),'info');
};
window.ctxEdit=()=>{
  hideCtx();if(!ctxMsgData||!canEdit(ctxMsgData))return;
  cancelReply();
  editing={cid:chatId,id:ctxMsgId,old:ctxMsgData.text};
  document.getElementById('reply-name').textContent=tr('تعديل الرسالة');
  document.getElementById('reply-text').textContent=cut(ctxMsgData.text,80);
  document.getElementById('reply-bar').classList.add('show');
  const t=document.getElementById('txt');t.value=ctxMsgData.text;resize(t);syncComposer();t.focus();
};
async function saveEdit(text){
  const e=editing,inp=document.getElementById('txt');
  inp.value='';resize(inp);cancelReply();syncComposer();
  if(text===e.old)return;
  const batch=writeBatch(db),change={};
  batch.update(doc(db,'conversations',e.cid,'messages',e.id),{text,editedAt:serverTimestamp()});
  if(shownMsgs[shownMsgs.length-1]?.id===e.id){
    const prefix=otherUser.group?`${me.displayName||me.email.split('@')[0]}: `:'';
    change.lastMsg=cut(prefix+cut(text),220);
  }
  if(pinnedMsgId===e.id)change.pinnedMsgText=cut(text);
  if(Object.keys(change).length)batch.update(doc(db,'conversations',e.cid),change);
  try{await batch.commit();}catch(err){console.warn('edit',err.code);showNotif(tr('تعذر تعديل الرسالة'),'error');}
}
window.ctxForward=()=>{
  hideCtx();if(!ctxMsgData||ctxMsgData.disappearAt)return;
  fwdMsg={from:chatId,id:ctxMsgId,m:ctxMsgData};
  const list=allCvs.filter(c=>c.id!==chatId&&!(!c.ou.group&&PEOPLE_BLOCKED().includes(c.ou.uid)));
  document.getElementById('fwd-list').innerHTML=list.length
    ?list.map(c=>`<button class="wide-btn" data-fwd="${esc(c.id)}">${c.ou.group?'👥 ':''}${esc(c.ou.name)}</button>`).join('')
    :`<p>${tr('مفيش محادثات تانية')}</p>`;
  document.getElementById('fwd-modal').classList.add('show');
};
document.getElementById('fwd-list').addEventListener('click',async e=>{
  const el=e.target.closest('[data-fwd]');
  const c=el&&allCvs.find(x=>x.id===el.dataset.fwd);
  if(!c||!fwdMsg)return;
  const {from,id,m}=fwdMsg;fwdMsg=null;closeModal('fwd-modal');
  const group=!!c.ou.group,to={cid:c.id,to:c.members.filter(u=>u!==me.uid),sender:group?(me.displayName||me.email.split('@')[0]):'',secs:c.disappearAfter||0,reply:null};
  showNotif(tr('جاري الإرسال...'),'info');
  try{
    if(m.type==='text')await postMessage(to,{type:'text',text:m.text,forwarded:true},cut(m.text));
    else{
      // الملف بيتنسخ على السيرفر لفولدر المحادثة التانية
      const {url}=(await httpsCallable(functions,'forwardFile')({from,messageId:id,to:c.id})).data;
      if(m.type==='image')await postMessage(to,{type:'image',imageUrl:url,forwarded:true},'📷 صورة');
      else if(m.type==='audio')await postMessage(to,{type:'audio',audioUrl:url,duration:Number(m.duration)||0,forwarded:true},'🎤 رسالة صوتية');
      else await postMessage(to,{type:'file',fileUrl:url,fileName:m.fileName,fileSize:m.fileSize||0,forwarded:true},cut('📎 '+m.fileName));
    }
    showNotif(tr('اتبعتت'),'info');
  }catch(err){console.warn('forward',err.code||err.name);showNotif(tr('تعذر إعادة التوجيه'),'error');}
});

// ─── بحث جوه المحادثة ──────────────────────────────────────
// من غير تشكيل، والهمزات والتاء المربوطة والألف المقصورة ما تفرقش
const plain=v=>String(v||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه');
window.openSearch=()=>{
  if(!chatId)return;
  document.getElementById('srch-bar').classList.add('show');
  if(msgLimit<5000){msgLimit=5000;subscribeMsgs?.();}   // البحث في كل المحادثة مش آخر 100 بس
  document.getElementById('msg-q').focus();runSearch();
};
window.closeSearch=()=>{
  document.getElementById('srch-bar').classList.remove('show');
  document.getElementById('msg-q').value='';document.getElementById('srch-n').textContent='';hits=[];
  document.querySelectorAll('.mrow.hit').forEach(r=>r.classList.remove('hit'));
};
window.runSearch=keep=>{
  const q=plain(document.getElementById('msg-q').value.trim()),current=hits[hitAt];
  hits=q?Object.values(window._msgs||{}).filter(m=>!m.deleted&&plain(m.type==='file'?m.fileName:m.text).includes(q)).map(m=>m.id):[];
  const at=keep===true?hits.indexOf(current):-1;
  hitAt=at>=0?at:hits.length-1;
  markHit(at<0);
};
window.stepSearch=d=>{if(hits.length){hitAt=(hitAt+d+hits.length)%hits.length;markHit(true);}};
function markHit(scroll){
  document.querySelectorAll('.mrow.hit').forEach(r=>r.classList.remove('hit'));
  document.getElementById('srch-n').textContent=document.getElementById('msg-q').value.trim()?(hits.length?`${hitAt+1}/${hits.length}`:'0'):'';
  const row=hits.length&&document.querySelector(`.mrow[data-id="${CSS.escape(hits[hitAt])}"]`);
  if(row){row.classList.add('hit');if(scroll)row.scrollIntoView({block:'center'});}
}

window.ctxReact=()=>{
  document.getElementById('ctx-menu').classList.remove('show');
  const menu=document.getElementById('ctx-menu');
  const picker=document.getElementById('react-picker');
  picker.style.top=(parseInt(menu.style.top)||200)+'px';
  picker.style.left=(parseInt(menu.style.left)||100)+'px';
  picker.classList.add('show');
};

window.pickReact=async(emoji)=>{
  document.getElementById('react-picker').classList.remove('show');
  if(!ctxMsgId||!chatId)return;
  const msgRef=doc(db,'conversations',chatId,'messages',ctxMsgId);
  await updateDoc(msgRef,{[`reactions.${me.uid}`]:emoji});
};

window.toggleReact=async(msgId,emoji)=>{
  if(!chatId)return;
  const mine=window._msgs?.[msgId]?.reactions?.[me.uid];
  await updateDoc(doc(db,'conversations',chatId,'messages',msgId),{[`reactions.${me.uid}`]:mine===emoji?deleteField():emoji});
};

window.ctxPin=async()=>{
  document.getElementById('ctx-menu').classList.remove('show');
  if(!ctxMsgData||!chatId)return;
  pinnedMsgId=ctxMsgId;
  pinnedMsgText=summary(ctxMsgData);
  await updateDoc(doc(db,'conversations',chatId),{pinnedMsgId,pinnedMsgText});
  renderPinned();
};

window.ctxDelete=async()=>{
  document.getElementById('ctx-menu').classList.remove('show');
  if(!ctxMsgId||!chatId||!ctxMsgData)return;
  const cid=chatId,id=ctxMsgId,m=ctxMsgData;
  const options=[{label:tr('حذف عندي بس'),value:'me'}];
  if(m.senderId===me.uid&&!m.deleted)options.push({label:tr('حذف عند الجميع (تراجع عن الإرسال)'),value:'all',danger:true});
  const choice=await ask(tr('حذف الرسالة'),'',options);
  if(!choice)return;
  const msgRef=doc(db,'conversations',cid,'messages',id),batch=writeBatch(db),cv={};
  const isLast=shownMsgs[shownMsgs.length-1]?.id===id;
  if(choice==='me'){
    batch.update(msgRef,{hiddenFor:arrayUnion(me.uid)});
    const at=allCvs.find(c=>c.id===cid)?.lastTime||chatData.lastTime;
    if(isLast&&at)cv[`hiddenPreview.${me.uid}`]=at.toMillis();
  }else{
    batch.update(msgRef,{deleted:true,text:'',imageUrl:'',audioUrl:'',fileUrl:'',fileName:'',replyTo:deleteField()});
    // النص ما يفضلش ظاهر في قائمة المحادثات ولا في التثبيت
    if(isLast)cv.lastMsg='🚫 تم حذف رسالة';
    if(pinnedMsgId===id){cv.pinnedMsgId=null;cv.pinnedMsgText='';}
  }
  if(Object.keys(cv).length)batch.update(doc(db,'conversations',cid),cv);
  await batch.commit().catch(()=>showNotif(tr('تعذر الحذف'),'error'));
};

// ─── نافذة اختيار/تأكيد (بدل confirm بتاع المتصفح) ─────────
let askDone=null;
function ask(title,text,options){
  askDone?.(null);
  document.getElementById('ask-title').textContent=title;
  document.getElementById('ask-text').textContent=text;
  const box=document.getElementById('ask-btns');box.innerHTML='';
  return new Promise(resolve=>{
    askDone=v=>{askDone=null;closeModal('ask-modal');resolve(v);};
    [...options,{label:tr('إلغاء'),value:null}].forEach(o=>{
      const b=document.createElement('button');
      b.className='wide-btn'+(o.danger?' danger':'');b.textContent=o.label;b.dataset.v=o.value||'';
      b.onclick=e=>{e.stopPropagation();askDone?.(o.value);};
      box.appendChild(b);
    });
    document.getElementById('ask-modal').classList.add('show');
  });
}
window.closeModal=id=>document.getElementById(id).classList.remove('show');

// ─── خيارات المحادثة ومعلومات المجموعة ─────────────────────
function modalError(id,text){const e=document.getElementById(id);e.textContent=text;e.style.display=text?'block':'none';}
const button=(label,act,danger)=>`<button class="wide-btn${danger?' danger':''}" data-cm="${act}">${label}</button>`;
window.openChatMenu=()=>{
  if(!chatId||!otherUser)return;
  modalError('cm-err','');
  const body=document.getElementById('cm-body'),group=otherUser.group,admin=group&&chatData.admin===me.uid;
  document.getElementById('cm-title').textContent=group?`👥 ${chatData.name}`:otherUser.name;
  let html='';
  if(!group&&otherUser.about)html+=`<p dir="auto">${esc(otherUser.about)}</p>`;
  if(isMuted(chatId))html+=button(tr('🔔 إلغاء الكتم'),'unmute');
  else html+=button(tr('🔕 كتم 8 ساعات'),'mute8')+button(tr('🔕 كتم أسبوع'),'mute7d')+button(tr('🔕 كتم على طول'),'mutex');
  if(!group)html+=button(PEOPLE_BLOCKED().includes(otherUser.uid)?tr('إلغاء الحظر'):tr('⛔ حظر'),'block',!PEOPLE_BLOCKED().includes(otherUser.uid));
  if(group){
    html+=chatData.members.map(u=>`<div class="row-item"><span>${esc(nameOf(u))}${u===chatData.admin?tr(' (المشرف)'):''}</span>${admin&&u!==me.uid?`<button data-cm="remove" data-id="${esc(u)}">${tr('إزالة')}</button>`:''}</div>`).join('');
    if(admin)html+=`<input type="email" id="cm-email" placeholder="${tr('بريد عضو جديد')}" style="margin-top:10px"/>${button(tr('+ إضافة عضو'),'add')}
      <input type="text" id="cm-name" maxlength="60" value="${esc(chatData.name)}" style="margin-top:10px"/>${button(tr('حفظ الاسم'),'rename')}`;
    html+=button(tr('حذف المحادثة عندي بس'),'mine')+button(tr('🚪 الخروج من المجموعة'),'leave',true);
    if(admin)html+=button(tr('🗑️ حذف المجموعة للجميع'),'delete',true);
  }else html+=button(tr('حذف المحادثة عندي بس'),'mine')+button(tr('🗑️ حذف المحادثة عند الطرفين'),'delete',true);
  body.innerHTML=html;
  document.getElementById('chat-modal').classList.add('show');
};

// «عندي بس»: كل الرسائل الحالية تتخفي عندي والمحادثة تخرج من قايمتي، والطرف التاني ما يتأثرش
async function removeForMe(cid){
  const c=allCvs.find(x=>x.id===cid);
  if(!c||!await ask(tr('حذف المحادثة عندك بس؟'),tr('رسائلها هتختفي عندك ومفيش استرجاع، وهتفضل موجودة عند الباقيين.'),[{label:tr('حذف عندي'),value:'yes',danger:true}]))return;
  try{
    const since=c.ou.group?[where('time','>=',c.joinedAt[me.uid])]:[];
    const snap=await getDocs(query(collection(db,'conversations',cid,'messages'),...since));
    const todo=snap.docs.filter(d=>!d.data().hiddenFor?.includes(me.uid));
    for(let i=0;i<todo.length;i+=400){
      const batch=writeBatch(db);
      todo.slice(i,i+400).forEach(d=>batch.update(doc(db,'conversations',cid,'messages',d.id),{hiddenFor:arrayUnion(me.uid)}));
      await batch.commit();
    }
    const change={[`unreadCount.${me.uid}`]:0};
    if(c.lastTime)change[`hiddenPreview.${me.uid}`]=`gone:${c.lastTime.toMillis()}`;
    await updateDoc(doc(db,'conversations',cid),change);
    if(chatId===cid)goBack();
  }catch(e){console.warn('remove for me',e.code);showNotif(tr('تعذر حذف المحادثة'),'error');}
}

async function deleteWholeChat(cid){
  showNotif(tr('جاري الحذف...'),'info');
  try{
    await httpsCallable(functions,'deleteConversation')({chatId:cid});
    if(chatId===cid)goBack();
  }catch(e){console.warn('delete chat',e.code);showNotif(tr('تعذر حذف المحادثة'),'error');}
}

document.getElementById('cm-body').addEventListener('click',async e=>{
  const el=e.target.closest('[data-cm]');
  if(!el||!chatId)return;
  const act=el.dataset.cm,cid=chatId,cvRef=doc(db,'conversations',cid),group=otherUser.group;
  modalError('cm-err','');
  try{
    const mutes={mute8:8*36e5,mute7d:7*864e5,mutex:100*365*864e5,unmute:0};
    if(act in mutes){
      closeModal('chat-modal');
      const muted={...mySet.muted};
      if(mutes[act])muted[cid]=Date.now()+mutes[act];else delete muted[cid];   // Firestore يرفض undefined
      await saveSettings({muted});
    }else if(act==='block'){
      closeModal('chat-modal');await toggleBlock();
    }else if(act==='mine'){
      closeModal('chat-modal');await removeForMe(cid);
    }else if(act==='delete'){
      closeModal('chat-modal');
      const text=group?tr('كل الرسائل والملفات هتتمسح عند كل الأعضاء ومفيش استرجاع.'):tr('كل الرسائل والملفات هتتمسح عندك وعند الطرف التاني ومفيش استرجاع.');
      if(await ask(group?tr('حذف المجموعة؟'):tr('حذف المحادثة؟'),text,[{label:tr('حذف نهائي'),value:'yes',danger:true}]))await deleteWholeChat(cid);
    }else if(act==='leave'){
      closeModal('chat-modal');
      if(!await ask(tr('الخروج من المجموعة؟'),tr('مش هتشوف رسائلها بعد كده.'),[{label:tr('خروج'),value:'yes',danger:true}]))return;
      const stay=others();
      if(!stay.length){await deleteWholeChat(cid);return;}
      const change={members:arrayRemove(me.uid)};
      if(chatData.admin===me.uid)change.admin=stay[0];
      stopChatListeners();
      await updateDoc(cvRef,change);
      if(chatId===cid)goBack();
    }else if(act==='remove'){
      await updateDoc(cvRef,{members:arrayRemove(el.dataset.id),[`joinedAt.${el.dataset.id}`]:deleteField()});
      el.closest('.row-item').remove();
    }else if(act==='add'){
      const u=await findUser(document.getElementById('cm-email').value.trim().toLowerCase());
      if(u===false)return modalError('cm-err',tr('تعذر البحث، حاول بعد دقيقة'));
      if(!u)return modalError('cm-err',tr('مش لاقي المستخدم ده'));
      if(chatData.members.includes(u.uid))return modalError('cm-err',tr('موجود في المجموعة بالفعل'));
      if(chatData.members.length>=50)return modalError('cm-err',tr('أقصى عدد 50 عضو'));
      users[u.uid]=u;
      await updateDoc(cvRef,{members:arrayUnion(u.uid),[`joinedAt.${u.uid}`]:serverTimestamp()});
      closeModal('chat-modal');showNotif(`${tr('اتضاف')} ${u.name}`,'info');
    }else if(act==='rename'){
      const name=document.getElementById('cm-name').value.trim();
      if(!name)return modalError('cm-err',tr('اكتب اسم المجموعة'));
      await updateDoc(cvRef,{name});
      closeModal('chat-modal');
    }
  }catch(err){console.warn('group',err.code||err.name);modalError('cm-err',tr('تعذر تنفيذ الطلب'));}
});

// ─── الإعدادات والحظر والحساب ──────────────────────────────
function loadSettings(){
  if(setUnsub)setUnsub();
  setUnsub=onSnapshot(doc(db,'settings',me.uid),snap=>{
    const wasHidden=mySet.hideRead;
    mySet=snap.data()||{};
    renderCvs(allCvs);applyBlocked();
    if(chatId){showMsgs();if(wasHidden&&!mySet.hideRead)markRead();}
    // السيرفر بيكتب الإشعار بلغتك
    if((mySet.lang||'ar')!==LANG)saveSettings({lang:LANG});
  },e=>console.warn('settings',e.code));
}
window.saveSettings=async change=>{
  mySet={...mySet,...change};
  try{await setDoc(doc(db,'settings',me.uid),mySet);}
  catch(e){console.warn('settings',e.code);showNotif(tr('تعذر حفظ الإعدادات'),'error');}
};
function applyBlocked(){
  const on=!!otherUser&&!otherUser.group&&PEOPLE_BLOCKED().includes(otherUser.uid);
  document.getElementById('active-chat').classList.toggle('blocked',on);
}
window.toggleBlock=async()=>{
  if(!otherUser||otherUser.group)return;
  const uid=otherUser.uid,list=PEOPLE_BLOCKED();
  if(!list.includes(uid)){
    if(!await ask(tr('حظر الشخص ده؟'),tr('مش هيقدر يبعتلك رسائل في المحادثة الخاصة. المجموعات المشتركة مش بتتأثر.'),[{label:tr('حظر'),value:'yes',danger:true}]))return;
    await saveSettings({blocked:[...list,uid]});
  }else await saveSettings({blocked:list.filter(u=>u!==uid)});
  applyBlocked();
};
window.openSettings=async()=>{
  document.getElementById('user-menu').classList.remove('open');
  const q=mySet.quiet||{};
  document.getElementById('set-lang').value=LANG;
  document.getElementById('set-hide').checked=!!mySet.hideRead;
  document.getElementById('set-quiet').checked=!!q.on;
  document.getElementById('set-from').value=q.from||'23:00';
  document.getElementById('set-to').value=q.to||'07:00';
  document.getElementById('set-modal').classList.add('show');
  renderBlocked();
};
async function renderBlocked(){
  const list=PEOPLE_BLOCKED();
  await Promise.all(list.map(userOf));
  document.getElementById('set-blocked').innerHTML=list.length?`<p>${tr('المحظورين')}</p>`+list.map(u=>`<div class="row-item"><span>${esc(users[u]?.name||tr('عضو'))}</span><button data-unblock="${esc(u)}">${tr('إلغاء الحظر')}</button></div>`).join(''):'';
}
document.getElementById('set-blocked').addEventListener('click',async e=>{
  const el=e.target.closest('[data-unblock]');
  if(!el)return;
  await saveSettings({blocked:PEOPLE_BLOCKED().filter(u=>u!==el.dataset.unblock)});
  renderBlocked();applyBlocked();
});
window.saveQuiet=()=>saveSettings({quiet:{on:document.getElementById('set-quiet').checked,from:document.getElementById('set-from').value||'23:00',
  to:document.getElementById('set-to').value||'07:00',tz:Intl.DateTimeFormat().resolvedOptions().timeZone||'Africa/Cairo'}});

let pfBlob=null;
window.openProfile=async()=>{
  document.getElementById('user-menu').classList.remove('open');
  pfBlob=null;modalError('pf-err','');
  let mine={};
  try{mine=(await getDoc(doc(db,'users',me.uid))).data()||{};}catch(e){}
  document.getElementById('pf-av').innerHTML=avatar(mine,gl(mine.name||me.email));
  document.getElementById('pf-user').value=mine.username||'';
  document.getElementById('pf-about').value=mine.about||'';
  document.getElementById('profile-modal').classList.add('show');
};
// الصورة بتتقص مربعة وتتصغر على الجهاز قبل الرفع
window.pickAvatar=async inp=>{
  const file=inp.files[0];inp.value='';
  if(!file)return;
  try{
    const img=await createImageBitmap(file),side=Math.min(img.width,img.height),c=document.createElement('canvas');
    c.width=c.height=320;
    c.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,320,320);
    pfBlob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85));
    document.getElementById('pf-av').innerHTML=`<img src="${c.toDataURL('image/jpeg',0.85)}" alt=""/>`;
  }catch(e){modalError('pf-err',tr('تعذر قراءة الصورة'));}
};
const HANDLE=/^[a-z][a-z0-9_]{2,19}$/;
const cleanHandle=v=>v.trim().replace(/^@/,'').toLowerCase();
// بالبريد أو باسم المستخدم، من السيرفر: بيرجّع البطاقة العامة بس من غير البريد
async function findUser(text){
  const value=text.trim().toLowerCase();
  if(!value)return null;
  try{return (await httpsCallable(functions,'findUser',{timeout:15000})({text:value})).data.user;}
  catch(e){console.warn('find',e.code);return false;} // false: البحث نفسه فشل
}
window.saveProfile=async()=>{
  const change={about:document.getElementById('pf-about').value.trim().slice(0,140)};
  const handle=cleanHandle(document.getElementById('pf-user').value),old=users[me.uid]?.username||'';
  if(handle&&!HANDLE.test(handle))return modalError('pf-err',tr('اسم المستخدم من 3 إلى 20: حروف إنجليزي وأرقام و _ ويبدأ بحرف'));
  if(handle&&handle!==old){
    try{
      const taken=await getDoc(doc(db,'usernames',handle));
      if(taken.exists()&&taken.data().uid!==me.uid)return modalError('pf-err',tr('اسم المستخدم ده محجوز'));
    }catch(e){console.warn('username',e.code);return modalError('pf-err',tr('تعذر الحفظ'));}
  }
  const write=async()=>{
    // الاسم بيتحجز ويتغير في دفعة واحدة، والقواعد بترفض لو حد سبقك
    const batch=writeBatch(db);
    if(handle!==old){
      if(handle)batch.set(doc(db,'usernames',handle),{uid:me.uid});
      if(old)batch.delete(doc(db,'usernames',old));
      change.username=handle||deleteField();
    }
    batch.update(doc(db,'users',me.uid),change);
    await batch.commit();
    users[me.uid]=(await getDoc(doc(db,'users',me.uid))).data();showMyAvatar(users[me.uid]); // ملفي أنا، البطاقة العامة بتتأخر ثواني
    closeModal('profile-modal');showNotif(tr('اتحفظ'),'info');
  };
  const failed=e=>{console.warn('profile',e.code);modalError('pf-err',tr('تعذر الحفظ'));};
  if(!pfBlob)return write().catch(failed);
  upload(`avatars/${me.uid}/${Date.now()}.jpg`,pfBlob,tr('تعذر رفع الصورة'),url=>{change.photo=url;return write().catch(failed);});
};

// ─── مجموعة جديدة ──────────────────────────────────────────
function renderDraft(){
  document.getElementById('g-list').innerHTML=groupDraft.map(u=>`<div class="row-item"><span>${esc(u.name)}</span><button onclick="dropFromNewGroup('${esc(u.uid)}')">${tr('إزالة')}</button></div>`).join('');
}
window.openNewGroup=()=>{
  groupDraft=[];renderDraft();modalError('g-err','');
  document.getElementById('g-name').value='';document.getElementById('g-email').value='';
  document.getElementById('group-modal').classList.add('show');
};
window.dropFromNewGroup=uid=>{groupDraft=groupDraft.filter(u=>u.uid!==uid);renderDraft();};
window.addToNewGroup=async()=>{
  const inp=document.getElementById('g-email'),email=inp.value.trim().toLowerCase();
  modalError('g-err','');
  if(!email)return modalError('g-err',tr('اكتب اسم المستخدم أو البريد'));
  const u=await findUser(email);
  if(u===false)return modalError('g-err',tr('تعذر البحث، حاول بعد دقيقة'));
  if(u?.uid===me.uid)return modalError('g-err',tr('انت مضاف تلقائياً'));
  if(!u)return modalError('g-err',tr('مش لاقي المستخدم ده'));
  if(!groupDraft.some(x=>x.uid===u.uid)&&groupDraft.length<49){groupDraft.push(u);users[u.uid]=u;renderDraft();}
  inp.value='';
};
window.createGroup=async()=>{
  const name=document.getElementById('g-name').value.trim();
  if(!name)return modalError('g-err',tr('اكتب اسم المجموعة'));
  if(!groupDraft.length)return modalError('g-err',tr('ضيف عضو واحد على الأقل'));
  const cid='g-'+Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>'abcdefghijklmnopqrstuvwxyz0123456789'[b%36]).join('');
  const members=[me.uid,...groupDraft.map(u=>u.uid)],joinedAt={};
  members.forEach(u=>joinedAt[u]=serverTimestamp());
  try{
    await setDoc(doc(db,'conversations',cid),{type:'group',name,admin:me.uid,members,joinedAt,lastMsg:'',lastTime:serverTimestamp()});
  }catch(e){console.warn('new group',e.code);return modalError('g-err',tr('تعذر إنشاء المجموعة'));}
  closeModal('group-modal');openChat(cid,cid);
};

// ─── PIN ───────────────────────────────────────────────────
function renderPinned(){
  const bar=document.getElementById('pinned-bar');
  if(pinnedMsgId){
    document.getElementById('pinned-text').textContent=show(pinnedMsgText);
    bar.classList.add('show');
  }else{bar.classList.remove('show');}
}

window.scrollToPin=()=>{
  if(!pinnedMsgId)return;
  scrollToMsg(pinnedMsgId);
};

window.scrollToMsg=(id)=>{
  const el=document.getElementById('msg-'+id)||document.querySelector(`[data-id="${CSS.escape(String(id))}"] .mb`);
  if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.style.transition='.3s';el.style.outline='2px solid var(--accent)';setTimeout(()=>el.style.outline='',1500);}
};

window.unpin=async()=>{
  pinnedMsgId=null;pinnedMsgText='';
  if(chatId)await updateDoc(doc(db,'conversations',chatId),{pinnedMsgId:null,pinnedMsgText:''});
  renderPinned();
};

// ─── REPLY ─────────────────────────────────────────────────
window.cancelReply=()=>{
  if(editing){editing=null;const t=document.getElementById('txt');t.value='';t.style.height='';syncComposer();}
  replyTo=null;document.getElementById('reply-bar').classList.remove('show');};

// زر الإرسال يظهر لما يكون فيه نص أو صورة، وغير كده الميكروفون والكاميرا
function syncComposer(){
  const has=!!pendImg||document.getElementById('txt').value.trim().length>0;
  document.querySelector('.inp-row2').classList.toggle('has-text',has);
}

// ─── TYPING INDICATOR ──────────────────────────────────────
window.handleTyping=el=>{
  // Update send/mic button instantly
  syncComposer();
  // Resize textarea (non-blocking)
  resize(el);
  // Firebase typing indicator - debounced separately, doesn't block input
  if(!chatId||!me)return;
  if(!isTyping){
    isTyping=true;
    setDoc(doc(db,'conversations',chatId,'typing',me.uid),{isTyping:true}).catch(()=>{});
  }
  clearTimeout(typingTimeout);
  typingTimeout=setTimeout(()=>{
    isTyping=false;
    setDoc(doc(db,'conversations',chatId,'typing',me.uid),{isTyping:false}).catch(()=>{});
  },2000);
};

// ─── DISAPPEAR ─────────────────────────────────────────────
window.openDisappear=()=>document.getElementById('disap-modal').classList.add('show');

window.setDisappear=async(secs)=>{
  disappearSecs=secs;
  document.querySelectorAll('.disap-opt').forEach(b=>b.classList.toggle('active',parseInt(b.dataset.val)===secs));
  if(chatId)await updateDoc(doc(db,'conversations',chatId),{disappearAfter:secs});
  updateDisappearBtn();
  document.getElementById('disap-modal').classList.remove('show');
};

function updateDisappearBtn(){
  const btn=document.getElementById('disap-btn');
  btn.classList.toggle('active',disappearSecs>0);
  btn.title=disappearSecs>0?`${tr('رسائل تختفي بعد')} ${fmtSecs(disappearSecs)}`:tr('رسائل تختفي');
}

// ─── SEND ──────────────────────────────────────────────────
// يثبّت المحادثة ووقت الاختفاء والرد لحظة الإرسال: لو المستخدم فتح محادثة تانية والرفع شغال، الرسالة تروح مكانها الصح
function target(){
  const group=!!otherUser.group;
  return {cid:chatId,to:others(),sender:group?(me.displayName||me.email.split('@')[0]):'',secs:disappearSecs,reply:replyTo};
}
// الرسالة وعداد غير المقروء بيتكتبوا مرة واحدة (batch + increment) لكل الأنواع
async function postMessage(to,fields,preview){
  const msg={...fields,senderId:me.uid,time:serverTimestamp(),readBy:[me.uid]};
  if(to.reply)msg.replyTo=to.reply;
  if(to.secs>0){
    msg.disappearAt=msg.expireAt=Timestamp.fromMillis(Date.now()+to.secs*1000);
    preview=HIDDEN;
  }
  const batch=writeBatch(db),cv=doc(db,'conversations',to.cid);
  batch.set(doc(collection(cv,'messages')),msg);
  const change={lastMsg:to.sender?cut(`${to.sender}: ${preview}`,220):preview,lastTime:serverTimestamp()};
  to.to.forEach(u=>change[`unreadCount.${u}`]=increment(1));
  batch.update(cv,change);
  await batch.commit();
}

window.send=async()=>{
  if(pendImg){sendImg();return;}
  const inp=document.getElementById('txt'),text=inp.value.trim();
  if(!text||!chatId||!otherUser)return;
  if(text.length>10000){showNotif(tr('الرسالة أطول من 10000 حرف'),'error');return;}
  if(editing&&editing.cid===chatId){await saveEdit(text);return;}
  const to=target();
  inp.value='';resize(inp);syncComposer();snd('send');
  // clear typing
  isTyping=false;clearTimeout(typingTimeout);
  setDoc(doc(db,'conversations',to.cid,'typing',me.uid),{isTyping:false}).catch(()=>{});
  cancelReply();
  try{await postMessage(to,{type:'text',text},cut(text));}
  catch(e){
    console.warn('send',e);showNotif(tr('تعذر إرسال الرسالة'),'error');
    if(chatId===to.cid&&!inp.value){inp.value=text;syncComposer();}
  }
};

function upload(path,blob,failText,done){
  const bar=document.getElementById('upbar');
  const task=uploadBytesResumable(ref(storage,path),blob,{contentType:blob.type||'application/octet-stream'});
  const fail=e=>{console.warn('upload',e);showNotif(failText,'error');bar.style.width='0%';};
  task.on('state_changed',
    s=>{bar.style.width=(s.bytesTransferred/s.totalBytes*100)+'%';},
    fail,
    async()=>{
      try{await done(await getDownloadURL(task.snapshot.ref));bar.style.width='0%';}
      catch(e){fail(e);}
    });
}

// على الموبايل زرار الإدخال بينزل سطر، والإرسال بزرار الإرسال
window.handleKey=e=>{if(e.key==='Enter'&&!e.shiftKey&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();send();}};
window.resize=el=>{
  // Use requestAnimationFrame to avoid layout thrashing on mobile
  requestAnimationFrame(()=>{
    el.style.height='auto';
    const newH=Math.min(el.scrollHeight,120);
    el.style.height=newH+'px';
  });
};

// ─── IMAGE ─────────────────────────────────────────────────
window.handleImg=inp=>{
  const file=inp.files[0];if(!file)return;
  if(file.size>5*1024*1024){showNotif(tr('الصورة أكبر من 5MB'),'error');return;}
  pendImg=file;
  const r=new FileReader();
  r.onload=e=>{document.getElementById('img-prev').src=e.target.result;document.getElementById('img-prev-wrap').classList.add('show');syncComposer();};
  r.readAsDataURL(file);inp.value='';
};

window.cancelImg=()=>{pendImg=null;document.getElementById('img-prev-wrap').classList.remove('show');syncComposer();};

function sendImg(){
  if(!pendImg||!chatId||!otherUser)return;
  const file=pendImg,to=target();
  if(file.size>10*1024*1024){showNotif(tr('الصورة أكبر من 10MB'),'error');return;}
  pendImg=null;syncComposer();
  document.getElementById('img-prev-wrap').classList.remove('show');
  cancelReply();snd('send');
  upload(`chats/${to.cid}/${Date.now()}_${file.name}`,file,tr('فشل رفع الصورة'),
    url=>postMessage(to,{type:'image',imageUrl:url},'📷 صورة'));
}

// ─── VOICE MESSAGES ────────────────────────────────────────
function showNotif(msg,type){
  // type: 'error' or 'info'
  const n=document.createElement('div');
  n.style.cssText='position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:'+(type==='error'?'rgba(255,101,132,0.95)':'rgba(108,99,255,0.95)')+';color:#fff;padding:10px 18px;border-radius:12px;font-family:Cairo,sans-serif;font-size:13px;z-index:999;max-width:80vw;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,0.4);animation:fu .2s ease';
  n.textContent=msg;
  document.body.appendChild(n);
  setTimeout(()=>n.remove(),3000);
}

function showMicPerm(msg){
  const banner=document.getElementById('perm-banner');
  document.getElementById('perm-text').textContent=msg||tr('التطبيق يحتاج إذن الميكروفون للرسائل الصوتية');
  banner.classList.add('show');
  // Auto hide after 6s
  setTimeout(()=>banner.classList.remove('show'),6000);
}

let voiceHeld=false;
window.startVoice=async()=>{
  if(!chatId||!otherUser)return;
  voiceHeld=true;
  const cid=chatId;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    // الزرار اتساب أو المحادثة اتغيرت وإحنا مستنيين الإذن: ما نسجلش
    if(!voiceHeld||chatId!==cid){stream.getTracks().forEach(t=>t.stop());return;}
    audioChunks=[];voiceSecs=0;
    mediaRecorder=new MediaRecorder(stream);
    mediaRecorder.ondataavailable=e=>audioChunks.push(e.data);
    mediaRecorder.start();
    document.getElementById('voice-rec').classList.add('show');
    document.getElementById('txt').style.display='none';
    document.getElementById('voice-timer').textContent='0:00';
    clearInterval(voiceTimer);
    voiceTimer=setInterval(()=>{voiceSecs++;document.getElementById('voice-timer').textContent=fmtSecs(voiceSecs);},1000);
  }catch(e){
    if(e.name==='NotAllowedError'){
      showMicPerm();
    }else{
      showMicPerm(e.message);
    }
  }
};

function endRecording(){
  mediaRecorder.stop();
  mediaRecorder.stream.getTracks().forEach(t=>t.stop());
  clearInterval(voiceTimer);
  document.getElementById('voice-rec').classList.remove('show');
  document.getElementById('txt').style.display='';
}

window.stopVoice=()=>{
  voiceHeld=false;
  if(!mediaRecorder||mediaRecorder.state==='inactive')return;
  const rec=mediaRecorder,chunks=audioChunks,duration=voiceSecs,to=target();
  if(duration>=1)rec.onstop=()=>{
    const blob=new Blob(chunks,{type:rec.mimeType||'audio/webm'});
    const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';
    cancelReply();
    upload(`chats/${to.cid}/voice_${Date.now()}.${ext}`,blob,tr('فشل رفع الصوت'),
      url=>{snd('send');return postMessage(to,{type:'audio',audioUrl:url,duration},'🎤 رسالة صوتية');});
  };
  endRecording();
};

window.cancelVoice=()=>{
  voiceHeld=false;
  if(mediaRecorder&&mediaRecorder.state!=='inactive'){mediaRecorder.onstop=null;endRecording();}
};

// ─── LIGHTBOX ──────────────────────────────────────────────
window.openLbox=url=>{document.getElementById('lbox-img').src=url;document.getElementById('lbox').classList.add('show');};
window.closeLbox=()=>document.getElementById('lbox').classList.remove('show');

// ─── NEW CHAT ──────────────────────────────────────────────
window.openNew=()=>{document.getElementById('modal').classList.add('show');document.getElementById('m-email').value='';document.getElementById('m-err').style.display='none';};
window.closeNew=()=>document.getElementById('modal').classList.remove('show');

window.startChat=async()=>{
  const email=document.getElementById('m-email').value.trim().toLowerCase();
  const err=document.getElementById('m-err');err.style.display='none';
  if(!email){err.textContent=tr('اكتب اسم المستخدم أو البريد');err.style.display='block';return;}
  const other=await findUser(email);
  if(other===false){err.textContent=tr('تعذر البحث، حاول بعد دقيقة');err.style.display='block';return;}
  if(!other){err.textContent=tr('مش لاقي المستخدم ده');err.style.display='block';return;}
  if(other.uid===me.uid){err.textContent=tr('مش ممكن تكلم نفسك 😄');err.style.display='block';return;}
  const cid=gid(me.uid,other.uid);
  const cd=await getDoc(doc(db,'conversations',cid));
  if(cd.exists()&&!cd.data().members?.includes(other.uid)){err.textContent=tr('المحادثة دي فيها مشكلة، ما تبعتش فيها');err.style.display='block';return;}
  try{
    if(!cd.exists())await setDoc(doc(db,'conversations',cid),{members:[me.uid,other.uid],lastMsg:'',lastTime:serverTimestamp()});
  }catch(e){err.textContent=tr('تعذر بدء المحادثة');err.style.display='block';return;}
  closeNew();openChat(cid,other.uid);
};

// ─── EMOJI ─────────────────────────────────────────────────
const EMOJIS=["😊","😂","❤️","👍","🔥","✨","🙏","😍","🎉","💯","😎","🌟","💪","🤔","😢","🥰","👋","🎊","💬","⭐","🌙","☀️","🎈","💎","🤣","😅","😆","🥳","😴","🤩","😏","🙄","😬","🤗","💀","👻","🎃","🎄","🎁","🏆","⚽","🎮","🎵","🎶","🍕","🍔","🍣","☕","🌹","🌊","🦋","🐱","🐶"];
document.getElementById('emj-panel').innerHTML=EMOJIS.map(e=>`<button class="ep-btn" onclick="addEmj('${e}')">${e}</button>`).join('');
window.toggleEmj=()=>{document.getElementById('emj-panel').classList.toggle('show');document.getElementById('emj-btn').classList.toggle('active');};
window.addEmj=e=>{const i=document.getElementById('txt');i.value+=e;i.focus();syncComposer();};

// ─── MOBILE BACK ───────────────────────────────────────────
window.goBack=()=>{
  if(history.state?.chat)history.back();else closeChat();
};
window.addEventListener('popstate',()=>closeChat());
function closeChat(){
  openSeq++;
  resetComposer();
  stopChatListeners();
  otherUser=null;chatData={};
  document.getElementById('sidebar').classList.remove('hidden');
  document.getElementById('chat-area').classList.remove('show');
  document.getElementById('active-chat').style.display='none';
  document.getElementById('empty').style.display='flex';
  chatId=null;
  renderCvs(allCvs);
}

// ─── المكالمات الصوتية ─────────────────────────────────────
// الصوت بيمشي بين الموبايلين (WebRTC). Firestore بيوصّل بس بيانات الاتصال في calls/{id}.
const RING_MS=45000,STALE_MS=120000;
const STUN=[{urls:'stun:stun.cloudflare.com:3478'}];
let call=null,incomingUnsub=null,ringT=null;

async function iceServers(cid){
  try{
    const {iceServers}=(await httpsCallable(functions,'getIceServers',{timeout:8000})({chatId:cid})).data;
    if(iceServers?.length)return iceServers;
  }catch(e){console.warn('ice',e.code);}
  return STUN;   // من غير سيرفر وسيط: المكالمة هتشتغل على أغلب الشبكات بس مش كلها
}
function ringSound(on,freq){
  clearInterval(ringT);ringT=null;
  if(!on){navigator.vibrate?.(0);return;}
  const beep=()=>{
    if(!call)return;
    // التطبيق في الخلفية: رنين الأندرويد شغال، فما نرنّش مرتين
    if(call.incoming&&document.hidden&&window.GchatApp?.calls)return;
    if(call.incoming)navigator.vibrate?.([500,200,500]);
    if(call.silent)return;
    try{
      actx??=new(window.AudioContext||window.webkitAudioContext)();actx.resume?.();
      const o=actx.createOscillator(),g=actx.createGain();o.connect(g);g.connect(actx.destination);
      o.frequency.value=freq;g.gain.value=call.incoming?.15:.05;o.start();o.stop(actx.currentTime+.8);
    }catch(e){}
  };
  beep();ringT=setInterval(beep,2500);
}
// أزرار ما بعد المكالمة، والسبيكر (محتاج تطبيق أندرويد 1.2 أو أحدث؛ المتصفح ما بيتحكمش في السماعة)
let after=null,recT=null,spk=false;
const phoneAudio=()=>typeof window.GchatApp?.callAudio==='function';
const btn=(id,on)=>{document.getElementById(id).style.display=on?'':'none';};
function audioMode(on){spk=false;document.getElementById('call-spk').classList.remove('on');if(phoneAudio())GchatApp.callAudio(on);}
window.toggleSpeaker=()=>{
  if(!call||!phoneAudio())return;
  spk=!spk;GchatApp.speaker(spk);
  document.getElementById('call-spk').classList.toggle('on',spk);
};
// محدش رد: نعرض رسالة صوتية أو محاولة تانية بدل ما الشاشة تختفي
function showAfter(c,message){
  after={cid:c.cid,peer:c.peer};
  callStatus(message);
  for(const id of ['call-spk','call-answer','call-mute','call-end'])btn(id,false);
  for(const id of ['call-voice','call-again','call-close'])btn(id,true);
  document.getElementById('call-voice-l').textContent=tr('رسالة صوتية');
  document.getElementById('call-close-l').textContent=tr('إغلاق');
  document.getElementById('call-voice').classList.remove('on');
  document.getElementById('call-ov').classList.add('show');
}
function endAfter(){
  if(!after)return;
  after=null;clearInterval(recT);recT=null;
  for(const id of ['call-voice','call-again','call-close'])btn(id,false);
  btn('call-end',true);
  document.getElementById('call-ov').classList.remove('show');
}
window.closeAfterCall=()=>{if(recT)cancelVoice();endAfter();};
window.callAgain=()=>{if(recT)cancelVoice();const same=after?.cid===chatId;endAfter();if(same)startCall();};
window.voiceAfterCall=()=>{
  if(!after||after.cid!==chatId)return;
  if(recT){stopVoice();endAfter();return;}   // الضغطة التانية بتبعت
  startVoice();
  document.getElementById('call-voice-l').textContent=tr('إرسال');
  document.getElementById('call-close-l').textContent=tr('إلغاء');
  document.getElementById('call-voice').classList.add('on');
  recT=setInterval(()=>{if(mediaRecorder?.state==='recording')callStatus(tr('جاري التسجيل...')+' '+fmtSecs(voiceSecs));},300);
};
function showCall(c,status){
  endAfter();
  btn('call-end',true);
  btn('call-spk',phoneAudio()&&!(c.incoming&&!c.answered));
  document.getElementById('call-av').innerHTML=avatar(c.peer,gl(c.peer.name));
  document.getElementById('call-nm').textContent=c.peer.name||'';
  callStatus(status);
  const waiting=c.incoming&&!c.answered;
  document.getElementById('call-answer').style.display=waiting?'':'none';
  document.getElementById('call-mute').style.display=waiting?'none':'';
  document.getElementById('call-mute').classList.remove('on');
  document.getElementById('call-end-l').textContent=tr(waiting?'رفض':'إنهاء');
  document.getElementById('call-ov').classList.add('show');
}
const callStatus=s=>{document.getElementById('call-st').textContent=s;};

async function openMic(){
  try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});}
  catch(e){showNotif(tr('لازم تسمح بالميكروفون علشان المكالمة'),'error');return null;}
}
// يجهز الاتصال: الميكروفون + المسارات اللي هتتبعت للطرف التاني
function connect(c,servers){
  const pc=c.pc=new RTCPeerConnection({iceServers:servers});
  c.stream.getTracks().forEach(t=>pc.addTrack(t,c.stream));
  pc.ontrack=e=>{const a=document.getElementById('call-audio');a.srcObject=e.streams[0];a.play().catch(()=>{});};
  pc.onicecandidate=e=>{if(e.candidate){c.outbox.push(JSON.stringify(e.candidate));sendIce(c);}};
  pc.onconnectionstatechange=()=>{
    if(call!==c)return;
    const s=pc.connectionState;
    clearTimeout(c.lostT);
    if(s==='connected'){
      c.since??=Date.now();
      clearInterval(c.clock);
      const tick=()=>callStatus(fmtSecs(Math.floor((Date.now()-c.since)/1000)));
      tick();c.clock=setInterval(tick,1000);
    }else if(s==='disconnected'){clearInterval(c.clock);callStatus(tr('النت ضعيف، بنحاول تاني...'));c.lostT=setTimeout(()=>finish(c,tr('المكالمة اتقطعت')),12000);}
    else if(s==='failed')finish(c,tr('تعذر الاتصال'));
  };
}
function sendIce(c){
  if(!c.ready||c.done)return;
  for(const s of c.outbox.splice(0))addDoc(collection(db,'calls',c.id,'ice'),{from:me.uid,c:s}).catch(e=>console.warn('ice',e.code));
}
// مرشحات الطرف التاني ما تتضافش قبل ما وصفه يوصل
function takeIce(c){
  if(!c.pc?.remoteDescription)return;
  for(const s of c.inbox.splice(0))c.pc.addIceCandidate(JSON.parse(s)).catch(e=>console.warn('ice',e.name));
}
function watchCall(c){
  c.unsubs.push(onSnapshot(collection(db,'calls',c.id,'ice'),snap=>{
    snap.docChanges().forEach(ch=>{const d=ch.doc.data();if(ch.type==='added'&&d.from!==me.uid)c.inbox.push(d.c);});
    takeIce(c);
  },e=>console.warn('ice',e.code)));
  c.unsubs.push(onSnapshot(doc(db,'calls',c.id),async snap=>{
    const d=snap.data();
    if(!d||call!==c)return;
    if(d.status==='ended')finish(c,tr('المكالمة انتهت'),false);
    else if(d.status==='declined')finish(c,tr('رفض المكالمة'),false,'ended',true);
    else if(d.status==='busy')finish(c,tr('في مكالمة تانية'),false,'ended',true);
    else if(d.status==='active'){
      // رد من جهاز تاني على نفس الحساب
      if(c.incoming&&!c.answering){finish(c,null,false);return;}
      if(!c.incoming&&!c.answered){
        c.answered=true;ringSound(false);clearTimeout(c.ringLimit);callStatus(tr('جاري الاتصال...'));
        try{await c.pc.setRemoteDescription({type:'answer',sdp:d.answer});takeIce(c);}
        catch(e){console.warn('answer',e.name);finish(c,tr('تعذر الاتصال'));}
      }
    }
  },e=>{console.warn('call',e.code);finish(c,tr('تعذر الاتصال'));}));
}
function newCall(props){return {unsubs:[],outbox:[],inbox:[],...props};}

window.startCall=async()=>{
  if(call||!chatId||!otherUser||otherUser.group)return;
  const c=call=newCall({id:doc(collection(db,'calls')).id,cid:chatId,peer:otherUser,incoming:false});
  showCall(c,tr('جاري الاتصال...'));
  c.stream=await openMic();
  if(c.stream&&call===c)audioMode(true);
  if(!c.stream||call!==c){c.stream?.getTracks().forEach(t=>t.stop());if(call===c)finish(c,null,false);return;}
  try{
    const servers=await iceServers(c.cid);
    if(call!==c)return;
    connect(c,servers);
    const offer=await c.pc.createOffer({offerToReceiveAudio:true});
    await c.pc.setLocalDescription(offer);
    if(call!==c)return;
    await setDoc(doc(db,'calls',c.id),{chatId:c.cid,from:me.uid,to:c.peer.uid,members:[me.uid,c.peer.uid],status:'ringing',offer:offer.sdp,createdAt:serverTimestamp()});
    c.ready=true;
    // اتقفلت وإحنا بنكتبها: ما نسيبش الطرف التاني بيرن
    if(call!==c){updateDoc(doc(db,'calls',c.id),{status:'ended'}).catch(()=>{});return;}
    sendIce(c);watchCall(c);
    callStatus(tr('بيرن...'));ringSound(true,440);
    c.ringLimit=setTimeout(()=>finish(c,tr('مفيش رد'),true,'ended',true),RING_MS);
  }catch(e){
    console.warn('call',e.code||e.name);
    finish(c,tr('تعذر الاتصال'),false);
  }
};

function listenForCalls(){
  incomingUnsub?.();
  const q=query(collection(db,'calls'),where('to','==',me.uid),where('status','==','ringing'));
  incomingUnsub=onSnapshot(q,snap=>{
    // اللي رنّ ووقف (المتصل قفل أو اترد من جهاز تاني)
    if(call?.incoming&&!call.answering&&!snap.docs.some(d=>d.id===call.id))finish(call,tr('المكالمة انتهت'),false);
    for(const ch of snap.docChanges())if(ch.type==='added')incoming(ch.doc.id,ch.doc.data());
  },e=>console.warn('calls',e.code));
}
async function incoming(id,d){
  const age=Date.now()-(d.createdAt?.toMillis?.()??Date.now());
  if(age>STALE_MS||call?.id===id||PEOPLE_BLOCKED().includes(d.from))return;
  if(call){updateDoc(doc(db,'calls',id),{status:'busy'}).catch(()=>{});return;}
  const c=call=newCall({id,cid:d.chatId,offer:d.offer,incoming:true,silent:isMuted(d.chatId),peer:{uid:d.from,name:''}});
  c.peer=await userOf(d.from).catch(()=>null)||c.peer;
  if(call!==c)return;
  showCall(c,tr('مكالمة صوتية واردة'));ringSound(true,660);
  watchCall(c);
  c.ringLimit=setTimeout(()=>finish(c,null,false),RING_MS);
  answerIfAsked();
}
// «رد» اتضغطت من شاشة الرنين في تطبيق الأندرويد: نرد أول ما المكالمة توصل للصفحة
let wantCall=null,wantT=null;
function answerIfAsked(){
  if(!wantCall||call?.id!==wantCall||!call.incoming)return;
  wantCall=null;clearTimeout(wantT);answerCall();
}
// الرقم بييجي من التطبيق نفسه بس (مش من رابط)، علشان مفيش لينك يقدر يفتح الميكروفون
window.GchatAnswerCall=()=>{
  const id=window.GchatApp?.takeCall?.();
  if(!id)return;
  wantCall=id;clearTimeout(wantT);
  wantT=setTimeout(()=>{if(wantCall&&me){wantCall=null;showNotif(tr('المكالمة انتهت'),'info');}},25000);
  answerIfAsked();
};
window.answerCall=async()=>{
  const c=call;
  if(!c?.incoming||c.answering)return;
  c.answering=true;ringSound(false);clearTimeout(c.ringLimit);
  c.stream=await openMic();
  if(call!==c){c.stream?.getTracks().forEach(t=>t.stop());return;}
  // من غير ميكروفون نسيبها ترن، يمكن يسمح ويرد تاني
  if(!c.stream){c.answering=false;c.ringLimit=setTimeout(()=>finish(c,null,false),RING_MS);return;}
  c.answered=true;audioMode(true);showCall(c,tr('جاري الاتصال...'));
  try{
    const servers=await iceServers(c.cid);
    if(call!==c)return;
    connect(c,servers);
    await c.pc.setRemoteDescription({type:'offer',sdp:c.offer});
    const answer=await c.pc.createAnswer();
    await c.pc.setLocalDescription(answer);
    if(call!==c)return;
    await updateDoc(doc(db,'calls',c.id),{status:'active',answer:answer.sdp});
    c.ready=true;sendIce(c);takeIce(c);
  }catch(e){
    console.warn('answer',e.code||e.name);
    // الرفض هنا معناه إن جهاز تاني رد الأول: ما نقفلش مكالمته
    finish(c,tr('تعذر الاتصال'),!/permission-denied/.test(e.code||''));
  }
};
window.toggleCallMute=()=>{
  const t=call?.stream?.getAudioTracks()[0];
  if(!t)return;
  t.enabled=!t.enabled;
  document.getElementById('call-mute').classList.toggle('on',!t.enabled);
};
window.hangUp=()=>{
  const c=call;
  if(!c)return;
  finish(c,null,true,c.incoming&&!c.answered?'declined':'ended');
};
// يقفل المكالمة هنا، ولو write يبلغ الطرف التاني
function finish(c,message,write=true,status='ended',noAnswer=false){
  if(c.done)return;
  c.done=true;
  if(write&&(c.ready||c.incoming))updateDoc(doc(db,'calls',c.id),{status}).catch(e=>console.warn('end',e.code));
  c.unsubs.forEach(u=>u());
  clearTimeout(c.ringLimit);clearTimeout(c.lostT);clearInterval(c.clock);
  c.stream?.getTracks().forEach(t=>t.stop());
  c.pc?.close();
  if(call!==c)return;
  call=null;ringSound(false);audioMode(false);
  document.getElementById('call-audio').srcObject=null;
  if(noAnswer&&!c.incoming&&!c.answered&&c.cid===chatId){showAfter(c,message);return;}
  document.getElementById('call-ov').classList.remove('show');
  if(message)showNotif(message,'info');
}
// خروج من الصفحة أو الحساب: مكالمة لسه بترن عندي تفضل ترن على أجهزتي التانية
function leaveCall(){
  closeAfterCall();
  if(call)finish(call,null,!call.incoming||!!call.answered);
}
window.addEventListener('pagehide',leaveCall);
GchatAnswerCall();   // «رد» والتطبيق كان مقفول

// ─── PERMISSIONS ──────────────────────────────────────────
async function checkPerms(){
  const perms=[];
  try{
    const cam=await navigator.permissions.query({name:'camera'});
    const mic=await navigator.permissions.query({name:'microphone'});
    if(cam.state==='denied')perms.push(tr('الكاميرا'));
    if(mic.state==='denied')perms.push(tr('الميكروفون'));
  }catch(e){}
  if(perms.length){
    document.getElementById('perm-text').textContent=tr('يحتاج إذن لـ:')+' '+perms.join(tr(' و '));
    document.getElementById('perm-banner').classList.add('show');
  }
}

window.requestPerms=async()=>{
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
    stream.getTracks().forEach(t=>t.stop());
    document.getElementById('perm-banner').classList.remove('show');
  }catch(e){
    showNotif(tr('افتح إعدادات Chrome وسمح للميكروفون والكاميرا'),'error');
  }
};

// ─── CAMERA ────────────────────────────────────────────────
let camStream=null,camFacing='environment';

window.openCamera=async()=>{
  try{
    camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:camFacing},audio:false});
    document.getElementById('cam-video').srcObject=camStream;
    document.getElementById('cam-modal').classList.add('show');
  }catch(e){
    if(e.name==='NotAllowedError'){
      document.getElementById('perm-text').textContent=tr('يحتاج إذن للكاميرا - اضغط منح الإذن');
      document.getElementById('perm-banner').classList.add('show');
    }else{showNotif(tr('تأكد من إذن الكاميرا في إعدادات Chrome'),'error');}
  }
};

window.closeCamera=()=>{
  if(camStream)camStream.getTracks().forEach(t=>t.stop());
  camStream=null;
  document.getElementById('cam-modal').classList.remove('show');
};

window.flipCamera=async()=>{
  camFacing=camFacing==='environment'?'user':'environment';
  if(camStream)camStream.getTracks().forEach(t=>t.stop());
  try{
    camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:camFacing},audio:false});
    document.getElementById('cam-video').srcObject=camStream;
  }catch(e){}
};

window.capturePhoto=()=>{
  const video=document.getElementById('cam-video');
  const canvas=document.getElementById('cam-canvas');
  canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  canvas.getContext('2d').drawImage(video,0,0);
  canvas.toBlob(blob=>{
    if(!blob)return;
    pendImg=new File([blob],'photo_'+Date.now()+'.jpg',{type:'image/jpeg'});
    const url=URL.createObjectURL(blob);
    document.getElementById('img-prev').src=url;
    document.getElementById('img-prev-wrap').classList.add('show');
    closeCamera();
  },'image/jpeg',0.92);
};

// ─── FILE SEND ─────────────────────────────────────────────
window.handleFile=inp=>{
  const file=inp.files[0];if(!file)return;
  if(file.size>25*1024*1024){showNotif(tr('الملف أكبر من 25MB'),'error');inp.value='';return;}
  sendFileToChat(file);
  inp.value='';
};

function sendFileToChat(file){
  if(!chatId||!otherUser)return;
  if(/^(text\/html|application\/xhtml|image\/svg)/.test(file.type)){showNotif(tr('نوع الملف ده غير مسموح'),'error');return;}
  const to=target(),name=cut(file.name,250);
  cancelReply();snd('send');
  upload(`chats/${to.cid}/files/${Date.now()}_${file.name}`,file,tr('فشل رفع الملف'),
    url=>postMessage(to,{type:'file',fileUrl:url,fileName:name,fileSize:file.size},cut('📎 '+name)));
}

// ─── FILE DOWNLOAD ─────────────────────────────────────────
window.downloadFile=async(url,name)=>{
  try{
    const res=await fetch(url);
    const blob=await res.blob();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=name;
    document.body.appendChild(a);a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  }catch(e){
    // fallback - open in new tab
    window.open(url,'_blank');
  }
};


// ─── THEME TOGGLE ──────────────────────────────────────────
window.toggleTheme=()=>{
  const isLight=document.body.classList.toggle('light-mode');
  document.getElementById('theme-btn').textContent=isLight?'☀️':'🌙';
  localStorage.setItem('gchat-theme',isLight?'light':'dark');
};
// Load saved theme
(()=>{
  const saved=localStorage.getItem('gchat-theme');
  if(saved==='light'){
    document.body.classList.add('light-mode');
    const btn=document.getElementById('theme-btn');
    if(btn)btn.textContent='☀️';
  }
})();

// ─── QUICK REACT (hover) ───────────────────────────────────
window.quickReact=async(msgId,emoji)=>{
  if(!chatId)return;
  const msgRef=doc(db,'conversations',chatId,'messages',msgId);
  const m=window._msgs?.[msgId];
  if(m?.reactions?.[me.uid]===emoji){
    const upd={};upd[`reactions.${me.uid}`]=null;
    await updateDoc(msgRef,upd);
  }else{
    await updateDoc(msgRef,{[`reactions.${me.uid}`]:emoji});
  }
};

// ─── FILE SIZE FORMAT ──────────────────────────────────────
function fmtSize(bytes){
  if(bytes<1024)return bytes+'B';
  if(bytes<1024*1024)return(bytes/1024).toFixed(1)+'KB';
  return(bytes/(1024*1024)).toFixed(1)+'MB';
}

// ─── TIME FORMAT ───────────────────────────────────────────
const days=()=>[tr('الأحد'),tr('الاثنين'),tr('الثلاثاء'),tr('الأربعاء'),tr('الخميس'),tr('الجمعة'),tr('السبت')];
function daysAgo(date){return Math.round((new Date().setHours(0,0,0,0)-new Date(date).setHours(0,0,0,0))/86400000);}
function dayLabel(date){
  const n=daysAgo(date);
  if(n<=0)return tr('اليوم');
  if(n===1)return tr('أمس');
  if(n<7)return days()[date.getDay()];
  return date.toLocaleDateString(LOCALE,{day:'numeric',month:'long',year:'numeric'});
}
function fmtClock(date){return date.toLocaleTimeString(LOCALE,{hour:'numeric',minute:'2-digit'});}
function fmt(date){return daysAgo(date)<=0?fmtClock(date):dayLabel(date);}
function tick(st){
  const label={pending:tr('جاري الإرسال'),sent:tr('اترسلت'),delivered:tr('وصلت'),read:tr('اتقرت')}[st];
  if(st==='pending')return`<span class="tick-pending" title="${label}">🕓</span>`;
  const path=st==='sent'?'M4 6l3 3 6-7':'M1 6l3 3 6-7M8 8.5l.5.5 7-7';
  return`<span class="ticks tick-${st}" title="${label}" aria-label="${label}"><svg viewBox="0 0 17 11"><path d="${path}"/></svg></span>`;
}
