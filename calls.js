import { collection, doc, setDoc, updateDoc, addDoc, onSnapshot, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js";
import { tr } from "./i18n.js?v=18c0c24f";

// اللي الملف محتاجه من app.js؛ بيتحدد مرة واحدة في initCalls
let db,functions,getMe,getChatId,getPeer,getRecorder,getVoiceSecs,audioCtx,showNotif,avatar,gl,userOf,fmtSecs,PEOPLE_BLOCKED,isMuted;
export function initCalls(app){
  ({db,functions,getMe,getChatId,getPeer,getRecorder,getVoiceSecs,audioCtx,showNotif,avatar,gl,userOf,fmtSecs,PEOPLE_BLOCKED,isMuted}=app);
  window.toggleSpeaker=()=>{
    if(!call||!phoneAudio())return;
    spk=!spk;GchatApp.speaker(spk);
    document.getElementById('call-spk').classList.toggle('on',spk);
  };
  window.closeAfterCall=()=>{if(recT)cancelVoice();endAfter();};
  window.callAgain=()=>{if(recT)cancelVoice();const same=after?.cid===getChatId(),video=after?.video;endAfter();if(same)startCall(video);};
  window.voiceAfterCall=()=>{
    if(!after||after.cid!==getChatId())return;
    if(recT){stopVoice();endAfter();return;}   // الضغطة التانية بتبعت
    startVoice();
    document.getElementById('call-voice-l').textContent=tr('إرسال');
    document.getElementById('call-close-l').textContent=tr('إلغاء');
    document.getElementById('call-voice').classList.add('on');
    recT=setInterval(()=>{if(getRecorder()?.state==='recording')callStatus(tr('جاري التسجيل...')+' '+fmtSecs(getVoiceSecs()));},300);
  };
  window.startCall=async video=>{
    if(call||!getChatId()||!getPeer()||getPeer().group)return;
    const c=call=newCall({id:doc(collection(db,'calls')).id,cid:getChatId(),peer:getPeer(),incoming:false,video:video===true});
    showCall(c,tr('جاري الاتصال...'));
    c.stream=await openMedia(c.video);
    if(c.stream&&call===c){audioMode(true,c.video);showLocal(c);}
    if(!c.stream||call!==c){c.stream?.getTracks().forEach(t=>t.stop());if(call===c)finish(c,null,false);return;}
    try{
      const servers=await iceServers(c.cid);
      if(call!==c)return;
      connect(c,servers);
      const offer=await c.pc.createOffer({offerToReceiveAudio:true,offerToReceiveVideo:c.video});
      await c.pc.setLocalDescription(offer);
      if(call!==c)return;
      await setDoc(doc(db,'calls',c.id),{chatId:c.cid,from:getMe().uid,to:c.peer.uid,members:[getMe().uid,c.peer.uid],status:'ringing',offer:offer.sdp,createdAt:serverTimestamp(),...(c.video&&{video:true})});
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
  window.GchatAnswerCall=()=>{
    const id=window.GchatApp?.takeCall?.();
    if(!id)return;
    wantCall=id;clearTimeout(wantT);
    wantT=setTimeout(()=>{if(wantCall&&getMe()){wantCall=null;showNotif(tr('المكالمة انتهت'),'info');}},25000);
    answerIfAsked();
  };
  window.answerCall=async()=>{
    const c=call;
    if(!c?.incoming||c.answering)return;
    c.answering=true;ringSound(false);clearTimeout(c.ringLimit);
    c.stream=await openMedia(c.video);
    if(call!==c){c.stream?.getTracks().forEach(t=>t.stop());return;}
    // من غير ميكروفون نسيبها ترن، يمكن يسمح ويرد تاني
    if(!c.stream){c.answering=false;c.ringLimit=setTimeout(()=>finish(c,null,false),RING_MS);return;}
    c.answered=true;audioMode(true,c.video);showCall(c,tr('جاري الاتصال...'));showLocal(c);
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
  window.toggleCallCam=()=>{
    const t=call?.stream?.getVideoTracks()[0];
    if(!t)return;
    t.enabled=!t.enabled;
    document.getElementById('call-cam').classList.toggle('on',!t.enabled);
  };
  // أمامية ⇄ خلفية من غير ما المكالمة تتقطع
  window.flipCallCam=async()=>{
    const c=call,old=c?.stream?.getVideoTracks()[0],sender=c?.pc?.getSenders().find(s=>s.track===old);
    if(!old||!sender||c.flipping)return;
    c.flipping=true;
    const face=c.face==='environment'?'user':'environment',enabled=old.enabled;
    old.stop();   // موبايلات كتير ما بتفتحش الكاميرتين مع بعض
    let track;
    try{track=(await navigator.mediaDevices.getUserMedia({video:camera(face)})).getVideoTracks()[0];c.face=face;}
    catch(e){try{track=(await navigator.mediaDevices.getUserMedia({video:camera(c.face||'user')})).getVideoTracks()[0];}catch(_){}}
    c.flipping=false;
    if(!track)return;
    if(call!==c||c.done){track.stop();return;}
    track.enabled=enabled;
    c.stream.removeTrack(old);c.stream.addTrack(track);
    await sender.replaceTrack(track);showLocal(c);
  };
  window.hangUp=()=>{
    const c=call;
    if(!c)return;
    finish(c,null,true,c.incoming&&!c.answered?'declined':'ended');
  };
  window.addEventListener('pagehide',leaveCall);
  GchatAnswerCall();   // «رد» والتطبيق كان مقفول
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
      const actx=audioCtx();actx.resume?.();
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
// الفيديو: السبيكر شغال من الأول، وده كمان بيوقف قفل الشاشة بحساس القرب ويسيبها منورة
function audioMode(on,video){
  spk=!!(on&&video);document.getElementById('call-spk').classList.remove('on');
  if(!phoneAudio())return;
  GchatApp.callAudio(on);
  if(spk)GchatApp.speaker(true);
}
// محدش رد: نعرض رسالة صوتية أو محاولة تانية بدل ما الشاشة تختفي
function showAfter(c,message){
  after={cid:c.cid,peer:c.peer,video:c.video};
  videoScreen(null);
  callStatus(message);
  for(const id of ['call-spk','call-cam','call-flip','call-answer','call-mute','call-end'])btn(id,false);
  for(const id of ['call-voice','call-again','call-close'])btn(id,true);
  document.getElementById('call-voice-l').textContent=tr('رسالة صوتية');
  document.getElementById('call-close-l').textContent=tr('إغلاق');
  document.getElementById('call-voice').classList.remove('on');
  document.getElementById('call-ov').classList.add('show');
}
export function endAfter(){
  if(!after)return;
  after=null;clearInterval(recT);recT=null;
  for(const id of ['call-voice','call-again','call-close'])btn(id,false);
  btn('call-end',true);
  document.getElementById('call-ov').classList.remove('show');
}
function showCall(c,status){
  endAfter();
  btn('call-end',true);
  // مكالمة الفيديو صوتها على السماعة الخارجية لوحده
  btn('call-spk',phoneAudio()&&!c.video&&!(c.incoming&&!c.answered));
  videoScreen(c);
  for(const id of ['call-cam','call-flip'])btn(id,c.video&&!(c.incoming&&!c.answered));
  document.getElementById('call-cam').classList.remove('on');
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

const camera=face=>({facingMode:face,width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}});
function videoScreen(c){document.getElementById('call-ov').classList.toggle('video',!!c?.video);}
function showLocal(c){const v=document.getElementById('call-local');v.srcObject=c.video?c.stream:null;v.style.transform=c.face==='environment'?'':'scaleX(-1)';if(c.video)v.play?.().catch(()=>{});}
async function openMedia(video){
  try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},...(video&&{video:camera('user')})});}
  catch(e){showNotif(tr(video?'لازم تسمح بالكاميرا والميكروفون علشان مكالمة الفيديو':'لازم تسمح بالميكروفون علشان المكالمة'),'error');return null;}
}
// يجهز الاتصال: الميكروفون + المسارات اللي هتتبعت للطرف التاني
function connect(c,servers){
  const pc=c.pc=new RTCPeerConnection({iceServers:servers});
  c.stream.getTracks().forEach(t=>pc.addTrack(t,c.stream));
  pc.ontrack=e=>{
    const a=document.getElementById('call-audio');a.srcObject=e.streams[0];a.play().catch(()=>{});
    if(c.video){const v=document.getElementById('call-remote');v.srcObject=e.streams[0];v.play().catch(()=>{});}
  };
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
  for(const s of c.outbox.splice(0))addDoc(collection(db,'calls',c.id,'ice'),{from:getMe().uid,c:s}).catch(e=>console.warn('ice',e.code));
}
// مرشحات الطرف التاني ما تتضافش قبل ما وصفه يوصل
function takeIce(c){
  if(!c.pc?.remoteDescription)return;
  for(const s of c.inbox.splice(0))c.pc.addIceCandidate(JSON.parse(s)).catch(e=>console.warn('ice',e.name));
}
function watchCall(c){
  c.unsubs.push(onSnapshot(collection(db,'calls',c.id,'ice'),snap=>{
    snap.docChanges().forEach(ch=>{const d=ch.doc.data();if(ch.type==='added'&&d.from!==getMe().uid)c.inbox.push(d.c);});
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


export function listenForCalls(){
  incomingUnsub?.();
  const q=query(collection(db,'calls'),where('to','==',getMe().uid),where('status','==','ringing'));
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
  const c=call=newCall({id,cid:d.chatId,offer:d.offer,video:d.video===true,incoming:true,silent:isMuted(d.chatId),peer:{uid:d.from,name:''}});
  c.peer=await userOf(d.from).catch(()=>null)||c.peer;
  if(call!==c)return;
  showCall(c,tr(c.video?'مكالمة فيديو واردة':'مكالمة صوتية واردة'));ringSound(true,660);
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
  for(const id of ['call-audio','call-remote','call-local'])document.getElementById(id).srcObject=null;
  if(noAnswer&&!c.incoming&&!c.answered&&c.cid===getChatId()){showAfter(c,message);return;}
  document.getElementById('call-ov').classList.remove('show');
  if(message)showNotif(message,'info');
}
// خروج من الصفحة أو الحساب: مكالمة لسه بترن عندي تفضل ترن على أجهزتي التانية
export function leaveCall(){
  closeAfterCall();
  if(call)finish(call,null,!call.incoming||!!call.answered);
}
export function stopListening(){incomingUnsub?.();incomingUnsub=null;}
