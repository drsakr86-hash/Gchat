"""Online now / last seen. Run: python3 tests/ui/test_presence.py"""
import sys
from playwright.sync_api import sync_playwright
from test_ui import route, ORIGIN
from test_social import SEED

results = []
def check(name, ok):
    results.append(bool(ok)); print(('ok   ' if ok else 'FAIL ') + name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 780})
        page = ctx.new_page(); errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', route)
        page.expose_function('__server', lambda *a: {'result': {}})
        page.goto(ORIGIN + '/')
        page.wait_for_function('window.__fake && window.__fake.authCb')
        page.evaluate(SEED)
        wait = lambda: page.wait_for_timeout(300)
        doc = lambda path: page.evaluate('p => window.__fake.docs.get(p) || null', path)
        peer = lambda online, ago: (page.evaluate('([o, ago]) => window.__fake.receive("presence/bob", {online: o, at: window.__fake.T(Date.now() - ago)})', [online, ago]), wait())
        head = lambda: page.inner_text('#ch-st')
        dot = lambda: page.locator('#ch-dot.on').count() == 1
        def hide_page(value):
            page.evaluate("v => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => v}); document.dispatchEvent(new Event('visibilitychange')); }", value); wait()
        wait()
        check('I am online once signed in', (doc('presence/me') or {}).get('online') is True)
        page.click('.ci[data-uid="bob"]'); page.wait_for_selector('[data-msg="mine"]')
        check('nothing known: the old line stays', head() == '<b>hi</b>' and not dot())
        peer(True, 0)
        check('a connected person shows as online', head() == 'متصل الآن' and dot())
        peer(False, 60000)
        check('after leaving it shows last seen', head().startswith('آخر ظهور') and not dot())
        peer(True, 600000)
        check('a stale "online" counts as last seen', head().startswith('آخر ظهور') and not dot())
        peer(True, 0); ctx.set_offline(True); wait()
        check('without internet no status is claimed', head() == '<b>hi</b>' and not dot())
        ctx.set_offline(False); wait()
        hide_page(True)
        check('leaving the app marks me offline', doc('presence/me')['online'] is False)
        hide_page(False)
        check('coming back marks me online', doc('presence/me')['online'] is True)
        page.evaluate('window.saveSettings({hidePresence: true})'); wait()
        check('hiding removes my status', doc('presence/me') is None)
        check('and I no longer see theirs', head() == '<b>hi</b>' and not dot())
        hide_page(True); hide_page(False)
        check('while hidden nothing is written', doc('presence/me') is None)
        page.evaluate('window.saveSettings({hidePresence: false})'); wait()
        check('showing it again works both ways', doc('presence/me')['online'] is True and head() == 'متصل الآن')
        page.evaluate('window.doLogout()'); wait()
        check('signing out marks me offline', doc('presence/me')['online'] is False)
        check('no page errors', not errors)
        if errors: print(errors)
        b.close()
    print(f'{sum(results)}/{len(results)}')
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__':
    main()
