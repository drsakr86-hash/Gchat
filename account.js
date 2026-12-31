// Deleting my account, and reporting a person or a message.
import { reauthenticateWithCredential, EmailAuthProvider, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js";
import { tr } from "./i18n.js?v=18c0c24f";

let ctx, pending = null, deleting = false;
const $ = id => document.getElementById(id);
const error = (id, text) => { $(id).textContent = text; $(id).style.display = text ? 'block' : 'none'; };

export function initAccount(c) { ctx = c; }

window.openDeleteAccount = () => {
  window.closeModal('set-modal');
  $('del-pass').value = ''; error('del-err', '');
  $('del-modal').classList.add('show');
};

window.doDeleteAccount = async () => {
  if (deleting) return;
  const me = ctx.getMe(), pass = $('del-pass').value;
  if (!pass) return error('del-err', tr('اكتب كلمة المرور'));
  const btn = $('del-ok');
  deleting = true; btn.disabled = true; error('del-err', '');
  try {
    await reauthenticateWithCredential(me, EmailAuthProvider.credential(me.email, pass));
    await me.getIdToken?.(true);   // the server wants to see that the password was just typed
  } catch (e) {
    deleting = false; btn.disabled = false;
    return error('del-err', ['auth/wrong-password', 'auth/invalid-credential'].includes(e.code) ? tr('كلمة المرور الحالية غلط')
      : e.code === 'auth/too-many-requests' ? tr('حاول تاني بعد شوية') : tr('خطأ: ') + (e.code || e.message));
  }
  btn.textContent = tr('جاري حذف الحساب...');
  // Nothing on this screen may write again (settings, presence) while the server is deleting.
  await ctx.quiet();
  try {
    await httpsCallable(ctx.functions, 'removeAccount', { timeout: 540000 })({});
    await signOut(ctx.auth);
    location.reload();
  } catch (e) {
    console.warn('delete account', e.code);
    error('del-err', tr('الحذف ما اكتملش. جرّب تاني.'));
    setTimeout(() => location.reload(), 4000);
  }
};

// `what` = {chatId, about} for a person, or {chatId, messageId} for one message.
export function openReport(what) {
  pending = what;
  $('rep-reason').value = 'harassment'; $('rep-note').value = ''; error('rep-err', ''); $('rep-ok').disabled = false;
  $('rep-modal').classList.add('show');
}

window.sendReport = async () => {
  if (!pending) return;
  $('rep-ok').disabled = true; error('rep-err', '');
  try {
    await httpsCallable(ctx.functions, 'reportContent')({ ...pending, reason: $('rep-reason').value, note: $('rep-note').value.trim() });
    pending = null;
    window.closeModal('rep-modal');
    ctx.showNotif(tr('البلاغ اتبعت'), 'info');
  } catch (e) {
    console.warn('report', e.code);
    $('rep-ok').disabled = false;
    error('rep-err', tr('تعذر إرسال البلاغ'));
  }
};
