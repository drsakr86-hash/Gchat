"""Runs the real index.html in Chromium against fake-firebase.js. Run: python3 tests/ui/test_ui.py"""
import pathlib, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent
EVIL = '<img src=x onerror="window.pwned=1">'
ORIGIN = 'https://gchat.test'

def route(r):
    url = r.request.url
    if url.startswith('https://www.gstatic.com/firebasejs/'):
        return r.fulfill(body=(HERE / 'fake-firebase.js').read_text(), content_type='text/javascript', headers={'Access-Control-Allow-Origin': '*'})
    if url.split('?')[0] == ORIGIN + '/':
        return r.fulfill(body=(ROOT / 'index.html').read_text(), content_type='text/html; charset=utf-8')
    for name, kind in (('app.js', 'text/javascript'), ('i18n.js', 'text/javascript'), ('notifications.js', 'text/javascript'), ('calls.js', 'text/javascript'), ('presence.js', 'text/javascript'), ('account.js', 'text/javascript'), ('styles.css', 'text/css')):
        if url.split('?')[0] == f'{ORIGIN}/{name}':
            return r.fulfill(body=(ROOT / name).read_text(), content_type=f'{kind}; charset=utf-8')
    return r.fulfill(status=404, body='')

SEED = """([EVIL]) => {
  const F = window.__fake, T = ms => ({ ms, seconds: ms/1000|0, toDate(){return new Date(ms)}, toMillis(){return ms} });
  F.docs.set('users/me', {uid:'me', name:'أنا', email:'me@t'});
  F.docs.set('users/evil', {uid:'evil', name:EVIL, email:'e@t'});
  F.docs.set('users/bob', {uid:'bob', name:'Bob', email:'bob@t'});
  F.docs.set('conversations/evil_me', {members:['evil','me'], lastMsg:EVIL, lastTime:T(Date.now()), unreadCount:{}, pinnedMsgId:'m1', pinnedMsgText:EVIL});
  F.docs.set('conversations/bob_me', {members:['bob','me'], lastMsg:'', lastTime:T(1), unreadCount:{}});
  const M = 'conversations/evil_me/messages/', base = i => ({senderId:'evil', time:T(1000+i), readBy:['evil']});
  for (let i = 0; i < 120; i++) F.docs.set(M+'old'+i, {...base(i), type:'text', text:'old '+i});
  F.docs.set(M+'m1', {...base(500), type:'text', text:EVIL, replyTo:{id:"x');window.pwned=1;//", senderName:EVIL, text:EVIL}, reactions:{evil:EVIL, me:null}});
  F.docs.set(M+"a');window.pwned=1;('", {...base(501), type:'file', fileName:"'+(window.pwned=1)+'"+EVIL, fileUrl:"javascript:window.pwned=1", fileSize:3});
  F.docs.set(M+'img', {...base(502), type:'image', imageUrl:'x" onerror="window.pwned=1'});
  F.docs.set(M+'gone', {...base(503), type:'text', text:'EXPIRED-SECRET', expireAt:T(Date.now()-1000), disappearAt:T(Date.now()-1000)});
  F.docs.set(M+'soon', {...base(504), type:'text', text:'SHORT-LIVED', expireAt:T(Date.now()+2500), disappearAt:T(Date.now()+2500)});
  F.auth = {uid:'me', email:'me@t', displayName:'أنا', emailVerified:true}; F.authCb(F.auth);
}"""

results = []
def check(name, ok):
    results.append(ok); print(('ok   ' if ok else 'FAIL ') + name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={'width': 1200, 'height': 800})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', route)
        page.goto(ORIGIN + '/')
        page.wait_for_function('!!(window.__fake && window.__fake.authCb)')
        check('signed out: sign-in screen', page.is_visible('#auth-screen'))
        page.evaluate(SEED, [EVIL])
        page.click('.ci[data-uid="evil"]')
        page.wait_for_selector('[data-msg="m1"]')
        check('newest messages shown when the chat has more than 100', 'SHORT-LIVED' in page.inner_text('#msgs') and 'old 0\n' not in page.inner_text('#msgs'))
        check('expired message is hidden', 'EXPIRED-SECRET' not in page.inner_text('#msgs'))
        page.click('[data-msg="m1"] .reply-ref')
        page.click('button.file-dl')
        page.wait_for_timeout(2800)
        check('disappearing message leaves the screen on time', 'SHORT-LIVED' not in page.inner_text('#msgs'))
        check('hostile name, text, file, link, id and reaction run no code', page.evaluate('window.pwned === undefined'))
        check('hostile text is shown as text', EVIL in page.inner_text('[data-msg="m1"]') and page.locator('#contacts img, #msgs img[src="x"]').count() == 0)
        check('empty reaction is not drawn as "null"', 'null' not in page.inner_text('#msgs'))

        def writes(prefix):
            return page.evaluate('p => window.__fake.log.filter(e => e.path.startsWith(p) && e.data.senderId).map(e => ({path:e.path, type:e.data.type, text:e.data.text}))', prefix)
        def unread():
            return page.evaluate("window.__fake.docs.get('conversations/evil_me').unreadCount.evil || 0")
        page.fill('#txt', 'hello'); page.press('#txt', 'Enter'); page.wait_for_timeout(100)
        page.set_input_files('#fa', files=[{'name': 'r.pdf', 'mimeType': 'application/pdf', 'buffer': b'x'}]); page.wait_for_timeout(100)
        page.set_input_files('#fi', files=[{'name': 'p.png', 'mimeType': 'image/png', 'buffer': b'x'}]); page.wait_for_timeout(200)
        page.click('#snd-btn'); page.wait_for_timeout(100)
        check('text, file and image each add 1 to the unread counter', unread() == 3)

        page.set_input_files('#fa', files=[{'name': 'x.html', 'mimeType': 'text/html', 'buffer': b'x'}]); page.wait_for_timeout(100)
        check('a web page is not accepted as an attachment', not page.evaluate("window.__fake.uploads.some(u => u.path.endsWith('.html'))"))

        # A slow upload, then the user opens another chat before it finishes.
        page.evaluate('window.__fake.hold = true')
        page.set_input_files('#fa', files=[{'name': 'private.pdf', 'mimeType': 'application/pdf', 'buffer': b'x'}])
        page.fill('#txt', 'draft for evil')
        page.click('.ci[data-uid="bob"]'); page.wait_for_timeout(200)
        page.evaluate('window.__fake.held.forEach(f => f()); window.__fake.hold = false'); page.wait_for_timeout(200)
        check('a late upload stays in the chat it was sent from', len(writes('conversations/bob_me/')) == 0 and writes('conversations/evil_me/')[-1]['type'] == 'file')
        check('a draft does not follow you into another chat', page.input_value('#txt') == '')

        # Ticks: sent, delivered, read. Then the recipient side marks delivery for a chat that is not open.
        page.evaluate('''() => { const F = window.__fake, T = ms => F.T(ms);
          const M = 'conversations/bob_me/messages/', d = Date.now();
          const mine = (i, extra) => ({senderId:'me', type:'text', text:'t'+i, time:T(d - 86400000 + i*1000), readBy:['me'], ...extra});
          F.docs.set(M+'s', mine(1, {}));
          F.docs.set(M+'d', mine(2, {deliveredTo:['bob']}));
          F.docs.set(M+'r', mine(3, {readBy:['me','bob'], time:T(d)})); }''')
        page.click('.ci[data-uid="bob"]')
        page.wait_for_selector('[data-msg="r"]')
        for key, state in (('s', 'sent'), ('d', 'delivered'), ('r', 'read')):
            check(state + ' tick', page.locator(f'[data-msg="{key}"] .tick-{state}').count() == 1)
        check('a date heading starts each day', page.locator('#msgs .day-sep').all_inner_texts() == ['أمس', 'اليوم'])
        page.evaluate('''() => { const F = window.__fake;
          F.docs.set('conversations/evil_me/messages/new', {senderId:'evil', type:'text', text:'hi', time:F.T(Date.now()), readBy:['evil']});
          F.docs.set('conversations/evil_me', {...F.docs.get('conversations/evil_me'), lastTime:F.T(Date.now()), unreadCount:{me:1}});
          F.poke(); }''')
        page.wait_for_timeout(300)
        got = page.evaluate("window.__fake.docs.get('conversations/evil_me/messages/new')")
        check('a message in a chat that is not open is marked delivered, not read', got.get('deliveredTo') == ['me'] and got['readBy'] == ['evil'])

        page.evaluate('window.__fake.authCb(null)'); page.wait_for_timeout(200)
        check('signing out clears the chats and stops every listener', page.evaluate('window.__fake.subs.size') == 0 and page.inner_text('#msgs') == '' and page.inner_text('#contacts') == '')
        page.evaluate("window.__fake.authCb({uid:'u', email:'u@t', emailVerified:false})"); page.wait_for_timeout(100)
        check('an unconfirmed account stays on the sign-in screen', page.is_visible('#auth-screen'))
        check('no script errors', not errors) or None
        if errors: print(errors)
        b.close()
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__':
    main()
