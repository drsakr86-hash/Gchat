"""The real index.html registering a device: real WebCrypto and IndexedDB in Chromium, real registry.js
behind the callable functions (in-memory database). The Android bridge is stubbed. Run: python3 tests/ui/test_push.py"""
import json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright
from test_ui import route, ORIGIN

HERE = pathlib.Path(__file__).parent
server = subprocess.Popen(['node', str(HERE / 'push_server.mjs')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
calls, mode = [], {'offline': False, 'force': None}

def rpc(op, uid=None, data=None):
    server.stdin.write(json.dumps({'op': op, 'uid': uid, 'data': data}) + '\n'); server.stdin.flush()
    return json.loads(server.stdout.readline())

def handle(op, data, uid):
    if mode['offline']: return {'error': 'functions/unavailable'}
    if mode['force'] and op == 'registerDevice': return {'result': {'status': mode['force'], 'nonce': data['nonce']}}
    r = rpc(op, uid, data)
    calls.append((op, uid, r.get('result', {}).get('status', r.get('reason'))))
    return r

def sends(uid): return rpc('targets', uid)['result']

# A stand-in for bridge.js. `sticky` = the phone keeps returning the same token after deleteToken.
BRIDGE = """window.GchatApp = { permission: () => 'granted', requestPermission: async () => {},
  getToken: async () => localStorage.tok || (localStorage.tok = 'tok-1'),
  deleteToken: async () => { localStorage.deletes = (+localStorage.deletes || 0) + 1;
    if (!localStorage.sticky) localStorage.tok = 'tok-' + (+(localStorage.tok || 'tok-1').slice(4) + 1); } };"""

results = []
def check(name, ok):
    results.append(ok); print(('ok   ' if ok else 'FAIL ') + name)

def sign_in(page, uid):
    page.evaluate("""uid => { const F = window.__fake; F.docs.set('users/' + uid, F.docs.get('users/' + uid) || {uid, name: uid, email: uid + '@t'});
      F.auth = {uid, email: uid + '@t', displayName: uid, emailVerified: true};
      sessionStorage.setItem('fakeUser', JSON.stringify(F.auth)); F.authCb(F.auth); }""", uid)

def idle(page, ms=600): page.wait_for_timeout(ms)
def stored(page, key):
    return page.evaluate("""key => new Promise(res => { const q = indexedDB.open('gchat-push', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get(key); g.onsuccess = () => { q.result.close(); res(g.result ?? null); }; }; })""", key)
def wipe(page):   # like clearing the app's data but keeping the phone's FCM token
    page.evaluate("""() => new Promise(res => { const q = indexedDB.open('gchat-push', 1);
      q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = () => { q.result.close(); res(); }; }; })""")
def legacy_writes(page):
    return page.evaluate("window.__fake.log.filter(e => e.data.fcmTokens).map(e => e.data.fcmTokens.op)")

def open_page(browser, init=BRIDGE):
    page = browser.new_context().new_page()
    errors.append(page)
    page.add_init_script(init)
    page.route('**/*', route)
    page.expose_function('__server', handle)
    load(page)
    return page

def load(page):
    page.goto(ORIGIN + '/')
    page.wait_for_function('!!(window.__fake && window.__fake.authCb)')

errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    page = open_page(b)

    sign_in(page, 'alice'); idle(page)
    check('sign-in registers the device on the server', sends('alice') == ['tok-1'])
    check('a registered device does not write the old public list', legacy_writes(page) == [])
    check('the signed-in account is stored for the service worker', stored(page, 'uid') == 'alice')
    check('the private key is stored non-extractable', page.evaluate("""() => new Promise(res => { const q = indexedDB.open('gchat-push', 1);
      q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('key'); g.onsuccess = () => res(g.result.privateKey.extractable === false); }; })"""))

    nonce = stored(page, 'state')['nonce']
    load(page); idle(page)
    check('after a reload the same key is used and nothing changes', sends('alice') == ['tok-1'] and stored(page, 'state')['nonce'] == nonce)

    page.evaluate('window.doLogout()'); idle(page)
    check('sign-out releases the device and deletes the phone token', sends('alice') == [] and page.evaluate('localStorage.tok') == 'tok-2')
    check('sign-out clears the stored account', stored(page, 'uid') is None and stored(page, 'state')['links'] == [])

    sign_in(page, 'bob'); idle(page)
    check('the phone moves to the second account', sends('bob') == ['tok-2'] and sends('alice') == [])

    mode['offline'] = True
    page.evaluate('window.doLogout()'); idle(page, 5500)
    check('offline sign-out keeps the release pending', sends('bob') == ['tok-2'] and stored(page, 'state')['links'] == ['bob'])
    mode['offline'] = False
    page.evaluate("window.dispatchEvent(new Event('online'))"); idle(page)
    check('the pending release is delivered when back online, without signing in', sends('bob') == [])

    sign_in(page, 'alice'); idle(page)
    token = page.evaluate('localStorage.tok')
    page.evaluate("sessionStorage.removeItem('fakeUser')")   # the session ends without the sign-out button, and offline
    mode['offline'] = True
    load(page); idle(page, 200)
    mode['offline'] = False
    sign_in(page, 'carol'); idle(page, 1500)
    check('another account on the same phone takes over; the first gets nothing', sends('carol') == [token] and sends('alice') == [])

    wipe(page); load(page); idle(page, 3500)
    fresh = page.evaluate('localStorage.tok')
    check('wiped storage: the token is rotated once and registered', fresh != token and fresh in sends('carol'))

    wipe(page); page.evaluate("localStorage.sticky = '1'; localStorage.deletes = '0'"); calls.clear()
    load(page); idle(page, 15500)
    check('same token after deleteToken: gives up after one try', page.evaluate('localStorage.deletes') == '1' and len(calls) == 1)
    load(page); idle(page, 2000)
    check('and does not try again on the next opening', page.evaluate('localStorage.deletes') == '1' and len(calls) == 2)
    check('and tells the user', 'تعذر' in page.inner_text('#notif-btn'))

    mode['force'] = 'limit'
    other = open_page(b)
    sign_in(other, 'dave'); idle(other)
    check('device limit: a clear message', '20' in other.inner_text('#notif-btn'))
    mode['force'] = None

    old = open_page(b, BRIDGE + "Object.defineProperty(window.crypto, 'subtle', { value: undefined });")
    sign_in(old, 'erin'); idle(old)
    check('without WebCrypto the old registration still works', legacy_writes(old) == ['union'])
    old.evaluate('window.doLogout()'); idle(old)
    check('and its sign-out removes only its own token, as before', legacy_writes(old) == ['union', 'remove'])

    other.evaluate('window.doLogout()'); idle(other)
    check('a token that never got registered is still removed from the old list at sign-out', legacy_writes(other) == ['remove'])

    broken = open_page(b, BRIDGE + "indexedDB.open = () => { throw new Error('temporary'); };")
    sign_in(broken, 'fred'); idle(broken)
    check('a passing storage error never falls back to the old public list', legacy_writes(broken) == [])

    net = open_page(b, BRIDGE + "localStorage.tok = localStorage.tok || 'tok-100';")   # a token no other phone here used
    sign_in(net, 'gina'); idle(net)
    net.evaluate("sessionStorage.removeItem('fakeUser')"); mode['offline'] = True
    load(net); idle(net, 200)
    sign_in(net, 'hana'); idle(net, 5500)
    check('offline account switch: not yet moved', sends('hana') == [] and len(sends('gina')) == 1)
    mode['offline'] = False
    net.evaluate("window.dispatchEvent(new Event('online'))"); idle(net, 7000)   # the offline retries finish first
    check('back online while signed in: the old account is released and the new one registered', sends('gina') == [] and len(sends('hana')) == 1)

    updated = open_page(b, BRIDGE + "localStorage.tok = localStorage.tok || 'tok-200';")
    load(updated); sign_in(updated, 'rana'); idle(updated, 1500)
    check('the old app registers as a phone that cannot ring', rpc('platforms', 'rana')['result'] == ['android'])
    updated.add_init_script('window.GchatApp.calls = true')   # same phone and token after installing the new APK
    updated.reload(); load(updated); sign_in(updated, 'rana'); idle(updated, 2500)
    check('after updating, the same phone is registered as one that can ring', rpc('platforms', 'rana')['result'] == ['android-call'])

    b.close()
server.kill()
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
