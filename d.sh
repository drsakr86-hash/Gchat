# Rules first, then functions; stops at the first failure. Run from the repository root.
set -e
firebase deploy --project chat-641b0 --only firestore:rules
firebase deploy --project chat-641b0 --only functions
firebase functions:list --project chat-641b0
echo DEPLOY-DONE
