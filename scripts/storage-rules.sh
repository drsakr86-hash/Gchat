#!/bin/bash
# One-off, run by the owner in Cloud Shell: apply storage.rules and show what is live afterwards.
P=chat-641b0; cd "$(dirname "$0")/.." || exit 1
firebase deploy --only storage --project $P 2>&1 | tail -6
api() { curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: $P" "https://firebaserules.googleapis.com/v1/$1"; }
R=$(api "projects/$P/releases" | jq -r '[.releases[]|select(.name|test("firebase.storage"))][0]|.rulesetName+" "+.updateTime'); echo "--- live: $R"
api "${R%% *}" | jq -r '.source.files[].content'
