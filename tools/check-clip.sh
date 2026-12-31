#!/bin/bash
# Checks the App Clip on a Mac. Usage: tools/check-clip.sh play | build   (run "npm ci && npm run sync" first)
#   play   plays the clip in an iPhone simulator, and compares its pictures
#   build  builds the app with the clip inside and checks its size and identity
set -euo pipefail
cd "$(dirname "$0")/.."
out=build/clip; mkdir -p "$out"; project=ios/App/App.xcodeproj

if [ "$1" = play ]; then
  phone=$(xcrun simctl list devices available | grep -oE 'iPhone [0-9]+ Pro \([0-9A-F-]{36}\)' | tail -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl bootstatus "$phone" -b
  xcodebuild build-for-testing -project $project -scheme Clip -destination "id=$phone" -derivedDataPath build/dd CODE_SIGNING_ALLOWED=NO > "$out/build.log" 2>&1 \
    || { grep -E 'error:' "$out/build.log" | sort -u; exit 1; }
  ok=0
  xcodebuild test-without-building -project $project -scheme Clip -destination "id=$phone" -derivedDataPath build/dd -resultBundlePath "$out/result.xcresult" CODE_SIGNING_ALLOWED=NO > "$out/test.log" 2>&1 || ok=$?
  xcrun xcresulttool export attachments --path "$out/result.xcresult" --output-path "$out/shots" || true
  rm -rf "$out/result.xcresult"
  grep -E "error:|Test Case|Executed|^SCENE|^SPEED|^KEPT|crash|Crash|Fatal error|Restarting|^[.0-9]{37,}$" "$out/test.log" || true
  if [ $ok != 0 ]; then # if something crashed, say where
    find ~/Library/Logs/DiagnosticReports -name '*Clip*.ips' -mmin -60 2>/dev/null | head -2 | while read -r f; do tail -n +2 "$f" | python3 -c '
import json, sys
r = json.load(sys.stdin); print("CRASH", r.get("exception"), r.get("termination"), r.get("asi"))
for q in r["threads"][r.get("faultingThread", 0)]["frames"][:25]: print("CRASH  ", r["usedImages"][q["imageIndex"]].get("name"), q.get("symbol"), q.get("sourceFile"), q.get("sourceLine"))' || true; done
  fi
  exit $ok
fi

xcodebuild archive -project $project -scheme App -configuration Release -destination generic/platform=iOS -archivePath "$out/app.xcarchive" \
  CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES DEVELOPMENT_TEAM=WD3VV9RBV9 > "$out/build.log" 2>&1 \
  || { grep -E 'error:' "$out/build.log" | sort -u; tail -30 "$out/build.log"; exit 1; }
app="$out/app.xcarchive/Products/Applications/App.app"; clip="$app/AppClips/Clip.app"
for a in "$app" "$clip"; do echo "== $a"; codesign -d --entitlements - --xml "$a" 2>/dev/null | plutil -convert xml1 -o - -; done | tee "$out/entitlements.txt"
grep -q 'WD3VV9RBV9.com.samirovsky.rulerunner.Clip' "$out/entitlements.txt"
get() { /usr/libexec/PlistBuddy -c "Print :$2" "$1/Info.plist"; }
for key in CFBundleShortVersionString CFBundleVersion; do [ "$(get "$app" $key)" = "$(get "$clip" $key)" ] || { echo "$key differs between the app and the clip"; exit 1; }; done
du -ak "$clip" | sort -rn | head -12
kb=$(du -sk "$clip" | cut -f1); echo "Clip size: $kb KB, uncompressed"
rm -rf "$out/app.xcarchive"
[ "$kb" -lt 10240 ] || { echo "Over 10 MB, Apple's strictest limit"; exit 1; }
