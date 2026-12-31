"""Delete for me / for everyone, deleting a chat, and groups. Run: python3 tests/ui/test_groups.py"""
import sys
from playwright.sync_api import sync_playwright
from test_ui import route, SEED, ORIGIN, EVIL

results = []
def check(name, ok):
    results.append(ok); print(('ok   ' if ok else 'FAIL ') + name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={'width': 1200, 'height': 800})
        errors, calls = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', route)
        def server(name, data, uid):
            calls.append((name, data)); return {'result': {'deleted': True}}
        page.expose_function('__server', server)
        page.goto(ORIGIN + '/')
        page.wait_for_function('window.__fake && window.__fake.authCb')
        page.evaluate(SEED, [EVIL])
        doc = lambda path: page.evaluate('p => window.__fake.docs.get(p) || null', path)
        def wait(ms=250): page.wait_for_timeout(ms)
        def menu(msg):
            page.locator(f'[data-msg="{msg}"]').click(button='right'); page.click('.ctx-item.danger'); page.wait_for_selector('#ask-modal.show')

        page.evaluate('''() => { const F = window.__fake, M = 'conversations/bob_me/messages/';
          F.docs.set(M+'his', {senderId:'bob', type:'text', text:'from bob', time:F.T(1000), readBy:['bob']});
          F.docs.set(M+'mine', {senderId:'me', type:'text', text:'from me', time:F.T(2000), readBy:['me']}); F.poke(); }''')
        page.click('.ci[data-uid="bob"]'); page.wait_for_selector('[data-msg="mine"]')

        menu('his')
        check("someone else's message can only be deleted for me", page.locator('#ask-btns button').all_inner_texts() == ['حذف عندي بس', 'إلغاء'])
        page.click('#ask-btns [data-v="me"]'); wait()
        got = doc('conversations/bob_me/messages/his')
        check('delete for me hides it here and keeps it for the other side', got['hiddenFor'] == ['me'] and got['text'] == 'from bob' and page.locator('[data-msg="his"]').count() == 0)
        menu('mine')
        check('my own message can also be deleted for everyone', len(page.locator('#ask-btns button').all_inner_texts()) == 3)
        page.click('#ask-btns [data-v="all"]'); wait()
        check('delete for everyone empties the message', doc('conversations/bob_me/messages/mine')['text'] == '' and 'تم حذف' in page.inner_text('#msgs'))
        menu('mine')
        check('a deleted line can still be removed from my side', page.locator('#ask-btns [data-v="all"]').count() == 0)
        page.click('#ask-btns [data-v="me"]'); wait()
        check('and then it is gone for me', page.locator('[data-msg="mine"]').count() == 0)

        page.click('#chat-menu-btn'); page.click('[data-cm="delete"]'); page.wait_for_selector('#ask-modal.show')
        page.locator('#ask-btns button', has_text='إلغاء').click(); wait()
        check('cancelling keeps the chat', calls == [])
        page.click('#chat-menu-btn'); page.click('[data-cm="delete"]'); page.click('#ask-btns [data-v="yes"]'); wait(400)
        check('confirming asks the server to delete this chat', calls == [('deleteConversation', {'chatId': 'bob_me'})])
        page.evaluate("window.__fake.docs.delete('conversations/bob_me'); window.__fake.poke()"); wait()

        row = page.locator('.ci').first
        n = len(calls); box = row.bounding_box()
        page.mouse.move(box['x'] + 30, box['y'] + 20); page.mouse.down(); wait(700); page.mouse.up()
        check('holding a chat in the list offers to delete it', page.locator('#ask-modal.show [data-v="yes"]').count() == 1)
        page.click('#ask-btns [data-v="yes"]'); page.click('#ask-btns [data-v=""]'); wait()
        check('and cancelling the confirmation keeps it', len(calls) == n)
        row.click(button='right'); page.click('#ask-btns [data-v="yes"]'); page.click('#ask-btns [data-v="yes"]'); wait()
        check('confirming from the list deletes that chat', len(calls) == n + 1 and calls[-1][0] == 'deleteConversation')
        cid = row.get_attribute('data-cid'); n = len(calls)
        page.evaluate("cid => { const F = window.__fake; F.docs.set(`conversations/${cid}/messages/old`, {senderId: 'me', type: 'text', text: 'old one', time: F.T(1000), readBy: ['me']}); F.poke(); }", cid)
        members = doc('conversations/' + cid)['members']
        row.click(button='right')
        check('the list offers both: for me only, or for both sides', page.locator('#ask-btns button').all_inner_texts() == ['📌 تثبيت المحادثة', 'حذف المحادثة عندي بس', '🗑️ حذف المحادثة عند الطرفين', 'إلغاء'])
        page.click('#ask-btns [data-v="mine"]'); page.click('#ask-btns [data-v="yes"]'); wait(500)
        listed = page.locator(f'.ci[data-cid="{cid}"]')
        check('for me only: it leaves my list', listed.count() == 0)
        old = doc(f'conversations/{cid}/messages/old')
        check('for me only: messages are hidden from me and kept for the others', old['hiddenFor'] == ['me'] and old['text'] == 'old one' and doc('conversations/' + cid)['members'] == members)
        check('for me only: nothing is asked to be deleted on the server', len(calls) == n)
        page.evaluate("cid => { const F = window.__fake; const c = F.docs.get('conversations/' + cid); F.docs.set('conversations/' + cid, {...c, lastMsg: 'new', lastTime: F.T(Date.now() + 5000)}); F.poke(); }", cid); wait()
        check('a new message brings the chat back', listed.count() == 1)
        listed.click(); wait(400)
        check('without the old messages', page.locator('[data-msg="old"]').count() == 0)

        page.evaluate("document.body.classList.add('light-mode'); document.getElementById('ask-modal').classList.add('show')")
        colors = page.evaluate("['#ask-modal .modal','#ask-modal h3'].map(q => getComputedStyle(document.querySelector(q))).map((s, i) => i ? s.color : s.backgroundColor)")
        check('light theme: the dialog is light with dark text', colors == ['rgb(255, 255, 255)', 'rgb(26, 26, 46)'])
        page.evaluate("document.body.classList.remove('light-mode'); document.getElementById('ask-modal').classList.remove('show')")

        page.click('#new-group-btn'); page.fill('#g-name', 'العيلة')
        page.fill('#g-email', 'bob@t'); page.click('[onclick="addToNewGroup()"]'); wait()
        page.fill('#g-email', 'e@t'); page.click('[onclick="addToNewGroup()"]'); wait()
        page.click('[onclick="createGroup()"]'); wait(500)
        gid = page.evaluate("[...window.__fake.docs.keys()].find(k => k.startsWith('conversations/g-') && k.split('/').length === 2)")
        g = doc(gid)
        check('a group is created with its members and the creator as admin', g['admin'] == 'me' and g['members'] == ['me', 'bob', 'evil'] and sorted(g['joinedAt']) == ['bob', 'evil', 'me'])
        check('the group opens with its name', page.inner_text('#ch-nm') == 'العيلة')
        page.fill('#txt', 'hello all'); page.click('#snd-btn'); wait(400)
        g = doc(gid)
        check('a group message counts as unread for every other member', g['unreadCount'] == {'bob': 1, 'evil': 1} and g['lastMsg'].endswith(': hello all'))
        key = page.evaluate("p => [...window.__fake.docs.keys()].find(k => k.startsWith(p + '/messages/'))", gid)
        mid = key.split('/')[-1]
        tick = lambda state: page.locator(f'[data-msg="{mid}"] .tick-{state}').count() == 1
        def mark(field, uids):
            page.evaluate('([k, f, u]) => { const F = window.__fake; F.docs.set(k, {...F.docs.get(k), [f]: u}); F.poke(); }', [key, field, uids]); wait()
        check('sent: one tick', tick('sent'))
        mark('deliveredTo', ['bob']); check('delivered to only some is still one tick', tick('sent'))
        mark('deliveredTo', ['bob', 'evil']); check('delivered to all: two faded ticks', tick('delivered'))
        mark('readBy', ['me', 'bob']); check('read by only some is not blue', tick('delivered'))
        mark('readBy', ['me', 'bob', 'evil']); check('read by all: two clear ticks', tick('read'))
        page.evaluate('''p => { const F = window.__fake;
          F.docs.set(p+'/messages/in', {senderId:'evil', type:'text', text:'hey', time:F.T(Date.now()), readBy:['evil']});
          F.docs.set(p+'/typing/bob', {isTyping:true}); F.poke(); }''', gid); wait()
        check("an incoming group message shows the sender's name, as text", page.locator('[data-msg="in"] .sender').inner_text() == EVIL and page.evaluate('window.pwned') is None)
        check('typing names who is typing', page.inner_text('#typing-bar').startswith('Bob'))

        page.click('#chat-menu-btn')
        check('the admin sees every member and the admin actions', page.locator('#cm-body .row-item').count() == 3 and page.locator('[data-cm="delete"]').count() == 1)
        page.click('#cm-body [data-cm="remove"][data-id="evil"]'); wait()
        g = doc(gid)
        check('removing a member drops their join date too', g['members'] == ['me', 'bob'] and 'evil' not in g['joinedAt'])
        page.click('#chat-modal .m-cancel')
        page.click('#chat-menu-btn'); page.click('[data-cm="leave"]'); page.click('#ask-btns [data-v="yes"]'); wait(400)
        g = doc(gid)
        check('a leaving admin hands the group over', g['members'] == ['bob'] and g['admin'] == 'bob')
        check('and the group leaves my list', page.locator(f'.ci[data-cid="{gid.split("/")[1]}"]').count() == 0 and not page.is_visible('#active-chat'))
        check('no script errors', not errors)
        if errors: print(errors)
        check('no read of another person\'s account record', not page.evaluate('window.__fake.denied || null'))
        b.close()
    print(f'{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__':
    main()
