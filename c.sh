# Read-only: prints counts and time differences per account, no personal data.
cat > zz_check.mjs <<'J'
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { sessionFrom } from './registry.js';
initializeApp({ projectId: 'chat-641b0' });
const { users } = await getAuth().listUsers(1000);
console.log('RESULT users', users.length);
for (const u of users) {
  const s = sessionFrom(u);
  console.log('RESULT disabled', s.disabled, 'verified', u.emailVerified, 'validSince', Number.isSafeInteger(s.validSince) && s.validSince > 0 ? 'ok' : 'MISSING', 'diff', s.validSince - s.createdAt);
}
J
GOOGLE_CLOUD_QUOTA_PROJECT=chat-641b0 node zz_check.mjs; rm zz_check.mjs
