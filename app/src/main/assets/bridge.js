// Runs inside the Gchat page before its own code. Gives the page window.GchatApp (notifications through Android, because a
// WebView has no web push) and saves downloads. The page's side is setupFCM() / removePush() in Gchat's index.html.
(function () {
  if (window.GchatApp || !window.GchatAndroid || window.top !== window) return;
  var native = window.GchatAndroid;
  var waiting = {};
  window.__gchatAnswer = function (what, value) {
    var list = waiting[what] || [];
    waiting[what] = [];
    list.forEach(function (fn) { fn(value); });
  };
  function ask(what, start) {
    return new Promise(function (resolve) {
      (waiting[what] = waiting[what] || []).push(resolve);
      start();
    });
  }
  window.GchatApp = {
    calls: true, // this version can ring for a call while the app is closed
    takeCall: function () { return native.takeCall(); },
    callAudio: function (on) { native.callAudio(!!on); },   // a call started / finished
    speaker: function (on) { native.speaker(!!on); },
    permission: function () { return native.notificationPermission(); },
    requestPermission: function () { return ask('permission', function () { native.requestNotifications(); }); },
    getToken: function () {
      return ask('token', function () { native.getToken(); }).then(function (v) {
        if (v.indexOf('ok ') !== 0) throw new Error(v);
        return v.slice(3);
      });
    },
    deleteToken: function () { native.deleteToken(); return Promise.resolve(); }
  };

  // Received files: the page downloads them as blob: links, which a WebView cannot save by itself.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (!a || !/^(blob|data):/.test(a.href)) return;
    e.preventDefault();
    var name = a.getAttribute('download') || 'file';
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (blob) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result); native.saveFile(name, blob.type || '', s.slice(s.indexOf(',') + 1)); };
      r.onerror = function () { native.saveFailed(); };
      r.readAsDataURL(blob);
    }).catch(function () { native.saveFailed(); });
  }, true);
})();
