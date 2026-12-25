# Read-only look at the live data before the stricter rules go out. Prints counts and chat ids only, no names or messages.
import json, subprocess, urllib.request, collections
P = 'chat-641b0'
T = subprocess.check_output(['gcloud', 'auth', 'print-access-token'], text=True).strip()

def get(url):
    r = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + T, 'x-goog-user-project': P})
    return json.load(urllib.request.urlopen(r))

def pages(url, key):
    tok = ''
    while True:
        d = get(url + (('&pageToken=' + tok) if tok else ''))
        yield from d.get(key, [])
        tok = d.get('nextPageToken')
        if not tok:
            return

acc = {u['localId']: u for u in pages(f'https://identitytoolkit.googleapis.com/v1/projects/{P}/accounts:batchGet?maxResults=500', 'users')}
base = f'https://firestore.googleapis.com/v1/projects/{P}/databases/(default)/documents/'
docs = lambda c: list(pages(base + c + '?pageSize=300', 'documents'))
users, chats = docs('users'), docs('conversations')

bad = []
for c in chats:
    cid = c['name'].split('/')[-1]
    m = [v.get('stringValue', '') for v in c.get('fields', {}).get('members', {}).get('arrayValue', {}).get('values', [])]
    if len(m) != 2 or cid != '_'.join(sorted(m)):
        bad.append(cid)

emails, wrong, orphan = collections.Counter(), 0, 0
for u in users:
    uid = u['name'].split('/')[-1]
    e = u.get('fields', {}).get('email', {}).get('stringValue', '').lower()
    emails[e] += 1
    if uid not in acc:
        orphan += 1
    elif e != acc[uid].get('email', '').lower():
        wrong += 1

unv = [i for i, u in acc.items() if not u.get('emailVerified')]
in_chats = sum(1 for i in unv if any(i in c['name'].split('/')[-1].split('_') for c in chats))
print('RESULT accounts', len(acc), '| unverified', len(unv), '| unverified with chats', in_chats)
print('RESULT chats', len(chats), '| bad ids', len(bad), bad[:10])
print('RESULT profiles', len(users), '| duplicate emails', sum(1 for n in emails.values() if n > 1), '| wrong email', wrong, '| without account', orphan)
