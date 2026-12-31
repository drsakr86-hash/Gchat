"""Privacy links, reporting, a chat with a deleted account, and deleting mine. Run: python3 tests/ui/test_account.py"""
import os, sys
from playwright.sync_api import sync_playwright
from test_ui import route, ORIGIN
from test_social import SEED

SHOTS = os.environ.get('SHOTS')
results = []
def check(name, ok):
    results.append(bool(ok)); print(('ok   ' if ok else 'FAIL ') + name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_context(viewport={'width': 390, 'height': 780}).new_page()
        errors, calls = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', route)
        def server(name, data, uid):
            calls.append((name, data)); return {'result': {'sent': True, 'deleted': True}}
        page.expose_function('__server', server)
        page.goto(ORIGIN + '/'); page.wait_for_function('window.__fake && window.__fake.authCb')
        def shot(name):
            if SHOTS: page.wait_for_timeout(600); page.screenshot(path=f'{SHOTS}/{name}.png')
        wait = lambda ms=250: page.wait_for_timeout(ms)

        check('sign-up links to the privacy policy', page.locator('#register-form a[href="privacy.html"]').count() == 1)
        page.evaluate(SEED)
        page.click('.ci[data-uid="bob"]'); page.wait_for_selector('[data-msg="mine"]')

        page.locator('[data-msg="mine"]').click(button='right')
        check('my own message cannot be reported', not page.is_visible('#ctx-report'))
        page.click('#msgs', position={'x': 5, 'y': 5})
        page.locator('[data-msg="his"]').click(button='right'); page.click('#ctx-report'); wait()
        page.select_option('#rep-reason', 'spam'); page.fill('#rep-note', 'ads'); shot('report'); page.click('#rep-ok'); wait(400)
        check('a message report goes to the server', calls[-1] == ('reportContent', {'chatId': 'bob_me', 'messageId': 'his', 'reason': 'spam', 'note': 'ads'}))
        check('the report window closes', not page.is_visible('#rep-modal'))
        page.click('#chat-menu-btn'); page.click('#cm-body [data-cm="report"]'); page.click('#rep-ok'); wait(400)
        check('the person can be reported from the chat menu', calls[-1] == ('reportContent', {'chatId': 'bob_me', 'about': 'bob', 'reason': 'harassment', 'note': ''}))

        page.evaluate("""() => { const F = window.__fake, c = F.docs.get('conversations/bob_me');
          F.docs.set('conversations/bob_me', {...c, closed: true}); F.poke(); }"""); wait(400)
        check('a chat with a deleted account has no composer and no calls',
              page.is_visible('.closed-bar') and not page.is_visible('.inp-area') and not page.is_visible('#call-btn'))
        shot('closed')
        page.click('.back-btn'); wait(); page.click('.ci[data-uid="sam"]'); wait(500)
        check('another chat still has its composer', page.is_visible('.inp-area') and not page.is_visible('.closed-bar'))
        page.click('.back-btn'); wait()

        page.evaluate("document.getElementById('user-menu').classList.add('open')"); page.click('#settings-btn'); wait()
        check('settings link to the privacy policy', page.locator('#set-modal a[href="privacy.html"]').count() == 1)
        shot('settings')
        page.click('#set-modal button[onclick="openDeleteAccount()"]'); page.click('#del-ok'); wait()
        check('deleting needs the password', page.is_visible('#del-err') and not any(n == 'removeAccount' for n, _ in calls))
        page.fill('#del-pass', 'secret'); shot('delete')
        with page.expect_navigation(): page.click('#del-ok')
        check('the account is removed by the server', ('removeAccount', {}) in calls)
        page.wait_for_function('window.__fake && window.__fake.authCb'); wait(400)
        check('and the sign-in screen is back', page.is_visible('#auth-screen'))
        check('no script errors', not errors) or print(errors)
        b.close()
    print(f'{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__': main()
