// ─── متصل الآن / آخر ظهور ──────────────────────────────────
// presence/{uid} = {online, at}. بنجدد كل دقيقة والتطبيق قدامك؛ لو الموبايل قفل فجأة
// ومالحقش يكتب "غير متصل"، الطرف التاني بيعتبره غير متصل بعد STALE.
import { doc, setDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { tr } from "./i18n.js?v=b30c5732";

const BEAT=60000,STALE=150000;
let env,uid=null,hidden=false,beatT=null,ownUnsub=null;
let peer=null,peerUnsub=null,peerData=null,peerSub='',staleT=null;

const mine=()=>doc(env.db,'presence',uid);
const write=online=>setDoc(mine(),{online,at:serverTimestamp()}).catch(e=>console.warn('presence',e.code));
function beat(){
  clearInterval(beatT);beatT=null;
  if(!uid||hidden||document.hidden)return;
  write(true);beatT=setInterval(()=>write(true),BEAT);
}
function stopBeat(){clearInterval(beatT);beatT=null;if(uid&&!hidden)write(false);}

export function initPresence(e){
  env=e;
  document.addEventListener('visibilitychange',()=>{document.hidden?stopBeat():beat();paint();});
  window.addEventListener('pagehide',stopBeat);
  window.addEventListener('pageshow',e=>{if(e.persisted)beat();});
  window.addEventListener('online',()=>{beat();paint();});
  window.addEventListener('offline',()=>paint());
}
// بتتنادي مع كل تحديث للإعدادات، فمحدش مخفي حالته يظهر ولو للحظة
export function startPresence(user,hide){
  if(uid===user&&hidden===!!hide)return;
  stopPresenceListeners();
  uid=user;hidden=!!hide;
  if(hidden)deleteDoc(mine()).catch(()=>{});
  else{
    // لو جهاز تاني لنفس الحساب اتقفل وكتب "غير متصل" وإحنا لسه فاتحين، نصلحها
    ownUnsub=onSnapshot(mine(),s=>{if(s.data()?.online===false&&!document.hidden&&beatT)write(true);},()=>{});
    beat();
  }
  if(peer)listen();
}
function stopPresenceListeners(){
  clearInterval(beatT);beatT=null;
  if(ownUnsub){ownUnsub();ownUnsub=null;}
  if(peerUnsub){peerUnsub();peerUnsub=null;}
  peerData=null;paint();
}
// قبل تسجيل الخروج (محتاج الحساب لسه داخل)
export async function goOffline(){
  if(!uid||hidden)return;
  clearInterval(beatT);beatT=null;
  if(ownUnsub){ownUnsub();ownUnsub=null;}
  await write(false);
}
export function stopPresence(){unwatchPeer();stopPresenceListeners();uid=null;hidden=false;}

function listen(){
  const id=peer;
  peerUnsub=onSnapshot(doc(env.db,'presence',id),s=>{if(id===peer){peerData=s.data()||null;paint();}},
    ()=>{if(id===peer){peerData=null;paint();}});   // حظر أو قواعد لسه ما اتنشرتش
}
// sub: السطر اللي بيظهر تحت الاسم لو مفيش حالة
export function watchPeer(id,sub){
  unwatchPeer();
  peer=id;peerSub=sub;
  if(uid)listen();
  paint();
}
export function unwatchPeer(){
  if(peerUnsub){peerUnsub();peerUnsub=null;}
  if(peer){peer=null;peerSub='';peerData=null;paint();}
}
// بعد الحظر أو إلغاؤه القواعد بتتغير، فنعيد الاستماع
export function refreshPeer(){if(peer&&uid){if(peerUnsub)peerUnsub();peerData=null;listen();paint();}}

export function paint(){
  clearTimeout(staleT);
  const st=document.getElementById('ch-st'),dot=document.getElementById('ch-dot');
  const at=peerData?.at?.toMillis?.();
  // اللي مخفي حالته ما يشوفش حالة غيره، ومن غير نت مفيش معلومة نعرضها
  const known=peer&&at&&!hidden&&navigator.onLine!==false&&!env.blocked(peer);
  const left=known&&peerData.online?at+STALE-Date.now():0;
  dot.classList.toggle('on',left>0);
  if(!peer)return;
  st.classList.toggle('online',left>0);
  st.textContent=!known?peerSub:left>0?tr('متصل الآن'):tr('آخر ظهور')+' '+env.when(new Date(at));
  if(left>0)staleT=setTimeout(paint,left+500);
}
