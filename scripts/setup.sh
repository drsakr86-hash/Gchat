#!/bin/bash
# One-off, run by the owner in Cloud Shell: apply the Firestore rules, show the current Storage rules, register the Android app.
P=chat-641b0; cd "$(dirname "$0")/.." || exit 1
firebase deploy --only firestore:rules --project $P 2>&1 | tail -6
echo "--- storage rules now"
api() { curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: $P" "https://firebaserules.googleapis.com/v1/$1"; }
api "projects/$P/releases" | jq -r '.releases[]|[.name,.updateTime]|@tsv'
R=$(api "projects/$P/releases" | jq -r '[.releases[]|select(.name|test("firebase.storage"))][0].rulesetName')
[ -n "$R" ] && [ "$R" != null ] && api "$R" | jq -r '.source.files[].content'
echo "--- android app"
firebase apps:list ANDROID --project $P 2>/dev/null | grep -q com.sakr.gchat || firebase apps:create ANDROID "Gchat Android" --package-name com.sakr.gchat --project $P 2>&1 | tail -4
ID=$(firebase apps:list ANDROID --project $P --json 2>/dev/null | jq -r '[.result[]|select((.packageName//.namespace)=="com.sakr.gchat")][0].appId')
echo "appId $ID"; firebase apps:sdkconfig ANDROID "$ID" --project $P 2>/dev/null | jq -r '[.project_info.project_id,.project_info.project_number,.client[].client_info.mobilesdk_app_id,.client[].api_key[].current_key]|unique[]' 
