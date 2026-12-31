"""Edit, copy, forward, search, profile, block, mute, read receipts, quiet hours and English. Run: python3 tests/ui/test_social.py"""
import re, sys, os
from playwright.sync_api import sync_playwright
from test_ui import route, ORIGIN

SEED = """() => {
  const F = window.__fake, T = F.T;
  F.docs.set('users/me', {uid:'me', name:'Me', email:'me@t'});
  F.docs.set('users/bob', {uid:'bob', name:'Bob', email:'bob@t', about:'<b>hi</b>'});
  F.docs.set('users/sam', {uid:'sam', name:'Sam', email:'sam@t'});
  F.docs.set('conversations/bob_me', {members:['bob','me'], lastMsg:'📷 صورة', lastTime:T(Date.now()), unreadCount:{}});
  F.docs.set('conversations/me_sam', {members:['me','sam'], lastMsg:'', lastTime:T(1), unreadCount:{}});
  const M = 'conversations/bob_me/messages/', now = Date.now();
  F.docs.set(M+'old', {senderId:'me', type:'text', text:'أحمد ancient', time:T(1000), readBy:['me']});
  F.docs.set(M+'his', {senderId:'bob', type:'text', text:'hello from bob', time:T(now-3000), readBy:['bob']});
  F.docs.set(M+'file', {senderId:'bob', type:'file', fileName:'a.pdf', fileUrl:'https://x/a', fileSize:3, time:T(now-2000), readBy:['bob']});
  F.docs.set(M+'mine', {senderId:'me', type:'text', text:'first draft', time:T(now-1000), readBy:['me','bob']});
  F.auth = {uid:'me', email:'me@t', displayName:'Me', emailVerified:true}; F.authCb(F.auth);
}"""

SHOTS = os.environ.get('SHOTS')
results = []
def check(name, ok):
    results.append(bool(ok)); print(('ok   ' if ok else 'FAIL ') + name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        def start(lang):
            ctx = b.new_context(viewport={'width': 390, 'height': 780})
            ctx.add_init_script(f"if(!localStorage.getItem('gchat-lang'))localStorage.setItem('gchat-lang','{lang}')")
            page = ctx.new_page()
            errors, calls = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', route)
            def server(name, data, uid):
                calls.append((name, data)); return {'result': {'url': 'https://firebasestorage.googleapis.com/v0/b/x/o/c?alt=media'}}
            page.expose_function('__server', server)
            page.goto(ORIGIN + '/')
            page.wait_for_function('window.__fake && window.__fake.authCb')
            return page, errors, calls
        def shot(page, name):
            if SHOTS: page.wait_for_timeout(700); page.screenshot(path=f'{SHOTS}/{name}.png')

        page, errors, calls = start('ar')
        page.evaluate(SEED)
        doc = lambda path: page.evaluate('p => window.__fake.docs.get(p) || null', path)
        wait = lambda ms=250: page.wait_for_timeout(ms)
        def ctx(msg, item):
            page.locator(f'[data-msg="{msg}"]').click(button='right'); page.click(item); wait()
        def chatmenu(action):
            page.click('#chat-menu-btn'); page.click(f'#cm-body [data-cm="{action}"]'); wait()
        def msgs(): return page.evaluate("[...window.__fake.docs].filter(([k])=>k.startsWith('conversations/bob_me/messages/')).map(([k,v])=>v)")
        page.click('.ci[data-uid="bob"]'); page.wait_for_selector('[data-msg="mine"]')
        shot(page, 'ar-chat')

        page.locator('[data-msg="his"]').click(button='right')
        check("no edit on someone else's message", not page.is_visible('#ctx-edit'))
        page.keyboard.press('Escape'); page.click('#msgs', position={'x': 5, 'y': 5})
        ctx('mine', '#ctx-edit')
        check('edit puts the text back in the box', page.input_value('#txt') == 'first draft')
        page.fill('#txt', 'final text'); page.press('#txt', 'Enter'); wait()
        m = doc('conversations/bob_me/messages/mine')
        check('the edit is saved and labelled', m['text'] == 'final text' and m.get('editedAt') and 'معدّلة' in page.inner_text('#msgs'))
        check('the chat list shows the edited text', doc('conversations/bob_me')['lastMsg'] == 'final text')

        ctx('his', '#ctx-fwd'); shot(page, 'ar-forward')
        page.click('#fwd-list [data-fwd="me_sam"]'); wait(500)
        sent = page.evaluate("[...window.__fake.docs].filter(([k])=>k.startsWith('conversations/me_sam/messages/')).map(([k,v])=>v)")
        check('a text is forwarded to the chosen chat and marked', len(sent) == 1 and sent[0]['text'] == 'hello from bob' and sent[0]['forwarded'] is True)
        ctx('file', '#ctx-fwd'); page.click('#fwd-list [data-fwd="me_sam"]'); wait(600)
        check('a file is copied by the server before it is forwarded', calls[-1] == ('forwardFile', {'from': 'bob_me', 'messageId': 'file', 'to': 'me_sam'}))

        page.click('#search-btn'); page.fill('#msg-q', 'احمد'); wait()
        check('search ignores Arabic spelling marks', page.locator('.mrow.hit[data-id="old"]').count() == 1)
        shot(page, 'ar-search')
        page.fill('#msg-q', 'zzz'); wait()
        check('search with no match highlights nothing', page.locator('.mrow.hit').count() == 0)
        page.click('#srch-bar button[onclick="closeSearch()"]')

        check('the header has no timer button', page.locator('#disap-btn').count() == 0)
        chatmenu('timer'); page.click('.disap-opt[data-val="300"]'); wait()
        check('the timer is set from the menu and marked by the name', doc('conversations/bob_me')['disappearAfter'] == 300 and page.locator('#ch-nm.timed').count() == 1)
        chatmenu('timer'); check('the chosen time is highlighted', page.locator('.disap-opt.active[data-val="300"]').count() == 1)
        page.click('.disap-opt[data-val="0"]'); wait()
        check('turning it off removes the mark', page.locator('#ch-nm.timed').count() == 0)
        def order(): return page.locator('#contacts .ci').evaluate_all('e => e.map(x => x.dataset.cid)')
        page.click('.back-btn')
        page.locator('.ci[data-cid="me_sam"]').click(button='right'); page.click('#ask-btns button:has-text("تثبيت المحادثة")'); wait(400)
        check('a chat pinned from the list moves to the top', doc('settings/me')['pinned'] == ['me_sam'] and order() == ['me_sam', 'bob_me'] and page.locator('.ci[data-cid="me_sam"] .ci-pin').count() == 1)
        page.click('.ci[data-cid="me_sam"]'); wait(); chatmenu('pin')
        check('unpinning from the chat menu restores the order', doc('settings/me')['pinned'] == [] and page.locator('.ci-pin').count() == 0)
        page.click('.back-btn'); page.click('.ci[data-uid="bob"]'); wait()
        PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f0005000101270d7c0000000049454e44ae426082')
        photos = lambda: [m for m in msgs() if m.get('type') == 'image']
        page.set_input_files('#fi', [{'name': f'{n}.png', 'mimeType': 'image/png', 'buffer': PNG} for n in 'abc'])
        check('several photos wait together', '3' in page.inner_text('#img-prev-txt') and page.is_visible('#img-prev-wrap'))
        page.click('#send-btn') if page.locator('#send-btn').count() else page.evaluate('send()'); wait(700)
        names = [m['imageUrl'].split('?')[0][-5:] for m in sorted(photos(), key=lambda m: m['imageUrl'])]
        check('they are all sent, in order', names == ['a.png', 'b.png', 'c.png'][:len(names)] and len(names) == 3 and not page.is_visible('#img-prev-wrap'))
        page.click('#chat-menu-btn')
        check("the other person's note is shown as text", '<b>hi</b>' in page.inner_text('#cm-body'))
        shot(page, 'ar-chat-menu')
        page.click('#cm-body [data-cm="mute8"]'); wait()
        check('mute is saved for this chat only', list(doc('settings/me')['muted']) == ['bob_me'])
        chatmenu('unmute')
        check('unmute removes it', not doc('settings/me')['muted'])
        chatmenu('block')
        if page.is_visible('#ask-modal'): page.click('#ask-btns button >> nth=0'); wait()
        check('block is saved and the box is replaced by a notice', doc('settings/me')['blocked'] == ['bob'] and page.is_visible('.blocked-bar') and not page.is_visible('#txt'))
        shot(page, 'ar-blocked')
        page.click('.blocked-bar button'); wait()
        if page.is_visible('#ask-modal'): page.click('#ask-btns button >> nth=0'); wait()
        check('unblock brings the box back', doc('settings/me')['blocked'] == [] and page.is_visible('#txt'))

        page.click('#back-btn') if page.locator('#back-btn').count() else page.click('.back-btn')
        def usermenu(text):
            page.click('#my-av'); page.click(f'#user-menu button:has-text("{text}")'); wait()
        if not page.locator('#my-av').count():
            def usermenu(text):
                page.evaluate("document.getElementById('user-menu').classList.add('open')"); page.click(f'#user-menu button:has-text("{text}")'); wait()
        usermenu('الإعدادات')
        page.check('#set-hide'); page.check('#set-quiet'); wait()
        s = doc('settings/me')
        check('hidden receipts and quiet hours are saved', s['hideRead'] is True and s['quiet']['on'] and s['quiet']['from'] == '23:00' and s['quiet']['tz'])
        shot(page, 'ar-settings')
        page.click('#set-modal button[onclick*="closeModal"]')
        page.evaluate("""() => { const F = window.__fake; F.docs.set('conversations/bob_me/messages/new', {senderId:'bob', type:'text', text:'unseen', time:F.T(Date.now()), readBy:['bob']}); F.poke(); }""")
        page.click('.ci[data-uid="bob"]'); wait(400)
        check('with receipts hidden, opening a chat marks delivered but not read', 'me' not in doc('conversations/bob_me/messages/new')['readBy'] and 'me' in doc('conversations/bob_me/messages/new').get('deliveredTo', []))
        page.click('.back-btn')
        usermenu('حسابي')
        page.fill('#pf-about', 'طبيب عيون')
        page.fill('#pf-user', 'no'); page.click('#profile-modal button[onclick="saveProfile()"]'); wait()
        check('a username that is too short is refused', page.is_visible('#pf-err') and not doc('users/me').get('username'))
        page.evaluate("() => window.__fake.docs.set('usernames/taken', {uid:'sam'})")
        page.fill('#pf-user', 'taken'); page.click('#profile-modal button[onclick="saveProfile()"]'); wait()
        check('a username someone else holds is refused', page.is_visible('#pf-err') and doc('usernames/taken') == {'uid': 'sam'})
        page.fill('#pf-user', '@My_Name'); shot(page, 'ar-profile')
        page.click('#profile-modal button[onclick="saveProfile()"]'); wait(500)
        check('the about line is saved', doc('users/me')['about'] == 'طبيب عيون')
        check('the username is claimed', doc('users/me')['username'] == 'my_name' and doc('usernames/my_name') == {'uid': 'me'})
        usermenu('حسابي'); page.fill('#pf-user', 'second'); page.click('#profile-modal button[onclick="saveProfile()"]'); wait(500)
        check('changing it frees the old one', doc('users/me')['username'] == 'second' and doc('usernames/my_name') is None)
        page.evaluate("() => { const F = window.__fake; F.docs.set('users/nora', {uid:'nora', name:'N'.repeat(60), email:'very.long.address.of.nora@example.com', username:'nora'}); F.docs.set('usernames/nora', {uid:'nora'}); }")
        page.click('button[onclick="openNew()"]'); page.fill('#m-email', '@Nora'); page.click('#modal .m-ok'); wait(500)
        check('a chat starts from a username', doc('conversations/me_nora') is not None)
        header = page.inner_text('.chat-hdr')
        check('the header shows the username, never the e-mail', '@nora' in header and 'example.com' not in header)
        check('a long name keeps the menu button on screen', page.locator('#chat-menu-btn').bounding_box()['x'] + 20 < 390)
        shot(page, 'ar-username')
        check('no script errors (Arabic)', not errors) or print(errors)

        page, errors, calls = start('ar')
        PHOTO = 'https://firebasestorage.googleapis.com/v0/b/x/o/avatars%2F'
        page.evaluate(SEED.replace("name:'Me', email:'me@t'}", f"name:'Me', email:'me@t', photo:'{PHOTO}me'}}")); wait_ = page.wait_for_timeout; wait_(400)
        check('my photo shows in the top circle', page.locator('#my-av img').count() == 1)
        page.evaluate("p => window.__fake.docs.set('users/bob', {uid:'bob', name:'Bob', email:'bob@t', photo:p})", PHOTO + 'bob')
        page.click('.ci[data-uid="bob"]'); wait_(400)
        check("opening a chat refreshes the other person's photo in the list", page.locator('.ci[data-uid="bob"] .ci-av img').count() == 1)

        page, errors, calls = start('en')
        check('sign-in screen is English and left to right', page.get_attribute('html', 'dir') == 'ltr' and 'Password' in page.inner_text('#auth-screen'))
        shot(page, 'en-signin')
        page.evaluate(SEED); wait(400)
        arabic = re.compile('[\u0621-\u064a]')
        check('stored photo preview is shown in English', 'Photo' in page.inner_text('#contacts'))
        check('chat list has no Arabic left', not arabic.search(page.inner_text('#app')))
        shot(page, 'en-list')
        page.click('.ci[data-uid="bob"]'); page.wait_for_selector('[data-msg="mine"]')
        left = [l for l in page.inner_text('#app').split('\n') if arabic.search(l)]
        check('open chat has no Arabic apart from the message people wrote', left == ['أحمد ancient']) or print(left)
        shot(page, 'en-chat')
        page.click('#chat-menu-btn'); wait()
        check('chat menu is English', not arabic.search(page.inner_text('#chat-modal'))) or print(page.inner_text('#chat-modal'))
        shot(page, 'en-chat-menu')
        page.click('#chat-modal button[onclick*="closeModal"]'); page.click('.back-btn')
        page.evaluate("document.getElementById('user-menu').classList.add('open')"); page.click('#settings-btn'); wait()
        left = [l for l in page.inner_text('#set-modal').split('\n') if arabic.search(l)]
        check('settings are English apart from the name of Arabic', all('عربي' in l for l in left)) or print(left)
        shot(page, 'en-settings')
        with page.expect_navigation(): page.select_option('#set-lang', 'ar')
        page.wait_for_function('window.__fake && window.__fake.authCb')
        check('switching back to Arabic restores right to left', page.get_attribute('html', 'dir') == 'rtl' and 'كلمة المرور' in page.inner_text('#auth-screen'))
        check('no script errors (English)', not errors) or print(errors)
        check('the app never reads another person\'s account record', not page.evaluate('window.__fake.denied || null'))
        b.close()
    print(f'{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__': main()
