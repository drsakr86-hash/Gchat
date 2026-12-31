"""Voice calls between two real Chromium pages: real WebRTC with a fake microphone, the call records
passed from one page's fake Firestore to the other. Run: python3 tests/ui/test_calls.py"""
import os, sys
from playwright.sync_api import sync_playwright
from test_ui import route, ORIGIN

SEED = """([uid, other]) => {
  const F = window.__fake, T = F.T;
  F.docs.set('users/a', {uid:'a', name:'أحمد', email:'a@t'});
  F.docs.set('users/b', {uid:'b', name:'Bob', email:'b@t'});
  F.docs.set('conversations/a_b', {members:['a','b'], lastMsg:'', lastTime:T(Date.now()), unreadCount:{}});
  window.__pcs = []; const PC = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends PC { constructor(c) { super(c); window.__pcs.push(this); } };
  F.auth = {uid, email:uid+'@t', displayName:uid, emailVerified:true}; F.authCb(F.auth);
}"""
SHOTS = os.environ.get('SHOTS')
results = []
def check(name, ok):
    results.append(bool(ok)); print(('ok   ' if ok else 'FAIL ') + name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
                                    '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'])
        pages, errors, outbox = {}, [], []
        def start(uid, other):
            ctx = b.new_context(viewport={'width': 390, 'height': 780}, permissions=['microphone', 'camera'])
            page = ctx.new_page(); pages[uid] = page
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', route)
            page.expose_function('__sync', lambda path, data: outbox.append((other, path, data)))
            page.expose_function('__server', lambda name, data, who: {'result': {'iceServers': []}})
            page.goto(ORIGIN + '/'); page.wait_for_function('window.__fake && window.__fake.authCb')
            page.evaluate(SEED, [uid, other]); page.wait_for_selector(f'.ci[data-uid="{other}"]')
            return page
        a, c = start('a', 'b'), start('b', 'a')
        def pump(until, seconds=15):
            for _ in range(int(seconds * 10)):
                while outbox:
                    to, path, data = outbox.pop(0)
                    pages[to].evaluate('([p, d]) => window.__fake.receive(p, d)', [path, data])
                if until(): return True
                a.wait_for_timeout(100)
            return False
        shown = lambda page: page.is_visible('#call-ov')
        status = lambda page: page.inner_text('#call-st')
        def calls(page): return page.evaluate("[...window.__fake.docs].filter(([k])=>/^calls\\/[^/]+$/.test(k)).map(([k,v])=>v.status)")
        def heard(page): return page.evaluate("""async () => { const pc = window.__pcs.at(-1); let n = 0;
            (await pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') n += r.bytesReceived; }); return n; }""")
        def shot(page, name):
            if SHOTS: page.screenshot(path=f'{SHOTS}/{name}.png')
        def dial():
            a.click('#call-btn'); return pump(lambda: shown(c) and c.is_visible('#call-answer'))

        a.click('.ci[data-uid="b"]'); a.wait_for_selector('#call-btn', state='visible')
        a.wait_for_timeout(1200); shot(a, 'call-header')
        check('the other side rings with the caller name', dial() and c.inner_text('#call-nm') == 'أحمد')
        shot(c, 'call-incoming'); shot(a, 'call-ringing')
        c.click('#call-answer')
        check('both sides connect', pump(lambda: all(x.evaluate("window.__pcs.at(-1)?.connectionState") == 'connected' for x in (a, c))))
        pump(lambda: False, 2)
        check('audio really arrives on both sides', heard(a) > 500 and heard(c) > 500)
        check('a call timer is shown', ':' in status(a) and ':' in status(c)); shot(a, 'call-active')
        a.click('#call-mute')
        check('mute turns the microphone track off', a.evaluate("window.__pcs.at(-1).getSenders()[0].track.enabled") is False)
        a.click('#call-mute')
        check('and on again', a.evaluate("window.__pcs.at(-1).getSenders()[0].track.enabled") is True)
        c.click('#call-end')
        check('hanging up closes both sides', pump(lambda: not shown(a) and not shown(c)))
        check('the call is recorded as ended and the microphone released',
              calls(a) == ['ended'] and a.evaluate("window.__pcs.at(-1).getSenders().every(s => !s.track || s.track.readyState === 'ended')"))

        check('a second call rings', dial())
        c.click('#call-end')
        check('declining tells the caller', pump(lambda: not shown(c) and a.is_visible('#call-voice')) and 'declined' in calls(a))
        check('and the caller is offered a voice message or another try',
              a.is_visible('#call-again') and a.is_visible('#call-close') and not a.is_visible('#call-end'))
        shot(a, 'call-no-answer')
        audios = lambda: a.evaluate("[...window.__fake.docs].filter(([k,v])=>k.startsWith('conversations/a_b/messages/')&&v.type==='audio').length")
        a.click('#call-voice'); pump(lambda: False, 2.5); shot(a, 'call-recording')
        check('recording shows on the call screen', ':' in status(a))
        a.click('#call-voice')
        check('the second tap sends the voice message', pump(lambda: audios() == 1 and not shown(a)))
        check('a call rings again', dial())
        c.click('#call-end'); pump(lambda: a.is_visible('#call-voice'))
        a.click('#call-voice'); pump(lambda: False, 1.5); a.click('#call-close')
        pump(lambda: False, 1)
        check('cancelling sends nothing and releases the screen', audios() == 1 and not shown(a) and not a.is_visible('#voice-rec'))
        a.evaluate("window.__spk = []; window.GchatApp = { calls: true, callAudio: on => __spk.push('call ' + on), speaker: on => __spk.push('speaker ' + on) }")
        check('a call rings on a phone with the speaker button', dial() and a.is_visible('#call-spk'))
        check('no speaker button before answering', not c.is_visible('#call-spk'))
        c.click('#call-answer'); pump(lambda: ':' in status(a))
        a.click('#call-spk'); shot(a, 'call-speaker'); a.click('#call-spk')
        c.click('#call-end'); pump(lambda: not shown(a) and not shown(c))
        check('speaker on, off, and the phone goes back to normal',
              a.evaluate('__spk') == ['call true', 'speaker true', 'speaker false', 'call false'])
        a.evaluate('delete window.GchatApp')
        a.evaluate("""() => { const F = window.__fake, T = F.T;
          [['missed',0,'a'],['answered',135,'a'],['missed',0,'b']].forEach(([outcome,duration,from],i) =>
            F.docs.set('conversations/a_b/messages/call_t'+i, {type:'call', outcome, duration, senderId:from, time:T(Date.now()+i), readBy:['a','b']}));
          F.poke(); }""")
        pump(lambda: a.locator('.call-row').count() == 3, 5)
        text = ' | '.join(a.locator('.call-row').all_inner_texts()); shot(a, 'call-log')
        check('the chat shows the calls', all(w in text for w in ('لم يتم الرد', 'مكالمة صادرة', '2:15', 'مكالمة فائتة')))
        a.locator('.call-row').last.click()
        check('tapping a call line calls back', pump(lambda: shown(c) and c.is_visible('#call-answer')))
        a.click('#call-end'); pump(lambda: not shown(c))

        check('a third call rings', dial())
        a.click('#call-end')
        check('the caller giving up stops the ringing', pump(lambda: not shown(c)))

        press = lambda cid: c.evaluate('id => { window.GchatApp = { calls: true, takeCall: () => { const x = id; id = null; return x; } }; GchatAnswerCall(); delete window.GchatApp; }', cid)
        ids = lambda: a.evaluate("[...window.__fake.docs].filter(([k,v])=>/^calls\\/[^/]+$/.test(k)&&v.status==='ringing').map(([k])=>k.split('/')[1])")
        connected = lambda: all(x.evaluate("window.__pcs.at(-1)?.connectionState") == 'connected' for x in (a, c))
        a.click('#call-btn'); a.wait_for_function("document.getElementById('call-st').textContent === 'بيرن...'")
        press(ids()[0])   # pressed on the Android screen before the page saw the call
        check('answer pressed on the phone screen connects when the call arrives', pump(connected))
        c.click('#call-end'); pump(lambda: not shown(a) and not shown(c))
        check('a call rings again', dial())
        press(ids()[0])
        check('answer pressed while the page already rings', pump(connected))
        c.click('#call-end'); pump(lambda: not shown(a) and not shown(c))
        check('a new call rings', dial())
        press('someOtherCall123'); pump(lambda: False, 1)
        check('an answer for another call does not answer this one', c.is_visible('#call-answer'))
        c.click('#call-end'); pump(lambda: not shown(a) and not shown(c))

        def seen(page): return page.evaluate("""async () => { const pc = window.__pcs.at(-1); let n = 0;
            (await pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'video') n += r.framesDecoded || 0; }); return n; }""")
        if a.is_visible('#call-close'): a.click('#call-close')
        both = lambda: all(x.evaluate("window.__pcs.at(-1)?.connectionState") == 'connected' for x in (a, c))
        a.click('#video-btn')
        check('a video call rings as video', pump(lambda: shown(c) and c.is_visible('#call-answer')) and 'فيديو' in status(c))
        c.click('#call-answer')
        check('video call connects', pump(both))
        pump(lambda: False, 2)
        check('pictures really arrive on both sides', seen(a) > 5 and seen(c) > 5)
        check('both pictures and camera buttons are shown', all(x.is_visible(i) for x in (a, c) for i in ('#call-remote', '#call-local', '#call-cam', '#call-flip')))
        shot(a, 'call-video')
        track = "window.__pcs.at(-1).getSenders().find(s => s.track?.kind === 'video').track"
        a.click('#call-cam'); off = a.evaluate(track + '.enabled')
        a.click('#call-cam')
        check('the camera can be turned off and on', off is False and a.evaluate(track + '.enabled') is True)
        old = a.evaluate(track + '.id'); a.click('#call-flip')
        check('flipping replaces the camera track', pump(lambda: a.evaluate(track + '.id') != old))
        before = seen(c); pump(lambda: False, 2)
        check('the picture keeps arriving after the flip', seen(c) > before + 5)
        a.evaluate("window.__tracks = window.__pcs.at(-1).getSenders().map(s => s.track)")
        c.click('#call-end')
        check('hanging up releases camera and microphone', pump(lambda: not shown(a) and not shown(c))
              and a.evaluate("__tracks.every(t => t.readyState === 'ended')"))
        check('a voice call afterwards looks as before', dial() and not c.is_visible('#call-remote') and not c.is_visible('#call-cam'))
        c.click('#call-end'); pump(lambda: a.is_visible('#call-voice')); a.click('#call-close')
        a.evaluate("window.__spk = []; window.GchatApp = { calls: true, callAudio: on => __spk.push('call ' + on), speaker: on => __spk.push('speaker ' + on) }")
        a.click('#video-btn'); pump(lambda: shown(c) and c.is_visible('#call-answer'))
        check('in the app a video call uses the loudspeaker', a.evaluate('__spk') == ['call true', 'speaker true'])
        c.click('#call-end'); pump(lambda: a.is_visible('#call-voice')); a.click('#call-close')
        a.evaluate('delete window.GchatApp')

        a.evaluate("window.__fake.docs.set('settings/a', {blocked:['b']}); window.__fake.poke()")
        pump(lambda: False, 1)
        check('no call button after blocking', not a.is_visible('#call-btn'))
        check('no page errors', not errors) or print(errors)
        b.close()
    print(f'{sum(results)}/{len(results)} passed'); sys.exit(0 if all(results) else 1)

if __name__ == '__main__':
    main()
