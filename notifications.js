import { doc, updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getMessaging, getToken, deleteToken, isSupported } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js";
import { tr } from "./i18n.js?v=df9f41c2";

// اللي الملف محتاجه من app.js؛ بيتحدد مرة واحدة في initNotifications
let fbApp,FC,db,functions,getMe,openChat,isGroupId,gid;
export function initNotifications(app){
  ({fbApp,FC,db,functions,getMe,openChat,isGroupId,gid}=app);
  // رجوع النت: نكمل أي فك ربط معلق، ولو فيه حساب مفتوح نسجله من جديد
  window.addEventListener('online',()=>{pushSerial(()=>releaseLinks(getMe()?.uid||null));if(getMe())setupFCM();});

  // الضغط على الإشعار يفتح المحادثة نفسها
  navigator.serviceWorker?.addEventListener('message',e=>{
    if(e.data?.type==='open-chat'&&getMe()&&e.data.senderId)openChat(e.data.chatId,e.data.senderId);
  });
  // الأندرويد: ضغطة على إشعار والتطبيق شغال
  window.GchatOpen=(cid,oid)=>{if(getMe()&&(isGroupId(cid)||cid===gid(getMe().uid,oid)))openChat(cid,oid);};
}

// ─── NOTIFICATIONS ────────────────────────────────────────
// الإشعار والتطبيق مقفول بيبعته السيرفر (functions/index.js) وبيعرضه firebase-messaging-sw.js.
// كل جهاز له مفتاح توقيع خاص بيه (مش بيخرج من المتصفح)، والسيرفر هو اللي بيربط توكن الإشعارات بالحساب.
// لو المتصفح ما يدعمش WebCrypto أو IndexedDB بنفضل على الطريقة القديمة (users/{uid}.fcmTokens).
let pushToken=null,registeredToken=null,rotatedThisRun=false,pushChain=Promise.resolve();
// عملية واحدة في المرة (وكمان بين التبويبات)
export function pushSerial(fn){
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
export const kvGet=k=>kv('readonly',o=>o.get(k)),kvSet=(k,v)=>kv('readwrite',o=>v===null?o.delete(k):o.put(v,k));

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
export async function releaseLinks(keep){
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
    if(getMe()?.uid!==user.uid)return 'gone';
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
export async function forgetScreen(){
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

export async function setupFCM(){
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
  const user=getMe();
  notifBtn(tr('⏳ جاري تفعيل الإشعارات...'));
  return pushSerial(async()=>{
    try{
      if(getMe()?.uid!==user.uid)return;
      let token=await getPushToken();
      if(!token||getMe()?.uid!==user.uid)return;
      pushToken=token;
      let status=await registerDevice(user,token);
      if(status==='rotate'){
        token=await rotateToken(token);
        if(token){pushToken=token;status=await registerDevice(user,token);}
      }
      if(status==='ok')registeredToken=token;
      if(status==='legacy'){await updateDoc(doc(db,'users',user.uid),{fcmTokens:arrayUnion(token)});status='ok';}
      if(getMe()?.uid!==user.uid)return;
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
export async function removePush(){
  const uid=getMe()?.uid;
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
export async function openChatFromLink(){
  const p=new URLSearchParams(location.search),cid=p.get('chat'),oid=p.get('from');
  if(!cid||!oid)return;
  history.replaceState(null,'',location.pathname);
  if(isGroupId(cid)||cid===gid(getMe().uid,oid))openChat(cid,oid);
}
