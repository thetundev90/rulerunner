# Rule Runner

A phone lane runner where you think while you run. A parcel runs down a mail belt, and only the postage stamp that fits the current rule is safe. The rule changes every 4 or 5 gates. The same code runs in the browser (`site/index.html`, no build step) and as an iPhone app (`ios/`).

## Files
- `site/rules.js`: the 25 rules, the course generator, speed and difficulty (`speedAt`, `gapAt`)
- `site/game.js`: 3D world, controls, scoring, outfits, screens
- `site/audio.js`: music and effects, made in code
- `site/native.js`: saved progress and vibration in the iPhone app
- `tools/rename.js`: changes the game's name and bundle id everywhere
- `tools/make-icon.js`: draws the launch screen from the game (the app icon is a finished picture)
- `tools/build-ios.sh`: the Mac build steps
- `.github/workflows/iphone.yml`: tests, builds and sends the app to TestFlight

Run `npm ci`, then `npm run build` and `npm test`.

## Send it to TestFlight
Every push to `main` is tested, built on a GitHub Mac and sent to TestFlight. Set this up once:

1. Run the pipeline once with the Apple secrets saved: it registers the bundle id `com.samirovsky.rulerunner`.
2. [Add a new iOS app](https://appstoreconnect.apple.com/apps) with that bundle id.
3. In this repository's [Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) (or in an environment named `prod`), add `ASC_KEY_P8` (the full text of the App Store Connect key file, a team key with Admin access), `ASC_KEY_ID` and `ASC_ISSUER_ID`.
4. In Actions, open iPhone app and press Run workflow.

Until the secrets exist, the pipeline only checks that the app builds. Never commit the key file: this repository is public.

## Before the public App Store release
Fill in `SUPPORT_EMAIL` in `store/privacy.html`, publish that page, then run the workflow with `public`.

## Licences
three.js 0.160.0 is under the MIT licence (`THREE-LICENSE`). The Grandstander font is under the SIL Open Font Licence (`FONT-LICENSE`).

## Ads and purchases (iPhone app only)
- `ads.json`: the AdMob ids. Test and TestFlight builds always use Google's test ids. Only a `public` build uses the real ones, and it stops if they are missing.
- `site/ads.js`: a banner on the start screen, a full-screen ad after every third finished round at most (and 2 minutes apart), optional videos, the consent message and the "Privacy and ads" window.
- `site/shop.js` and `site/shop-items.js`: Apple in-app purchases. Every item id is a product in App Store Connect, such as `com.samirovsky.rulerunner.plus`.
- `tools/mock-ads.js`: stands in for AdMob and Apple in the tests.

A `public` build also shows up in TestFlight. Don't tap its ads: Google closes accounts for that. Never ask or reward players for tapping an ad; rewarding a watched video is allowed. `@capacitor-community/admob` is held at 8.3.0 because later versions add a library that uses a private Apple API by default, which Apple can reject.

## App Clip
`ios/App/Clip` is a small demo that iPhones open without installing the game: three rules and fourteen gates, then an invitation to get the full game. It has no ads, purchases or data collection.

- [Apple's guidelines](https://developer.apple.com/design/human-interface-guidelines/app-clips) tell App Clips not to use web views. So `Stage.swift` runs the game's own files from `site/` in JavaScriptCore, `canvas.js` turns their drawing into numbers, and SwiftUI draws those. `clip.js` is the demo.
- `tools/check-clip.sh play` plays it in a simulator and compares it with pictures from a browser. `tools/check-clip.sh build` checks its size and identity. GitHub runs both on pull requests.
- After changing the drawings on purpose, run `tools/clip-scenes.js` to make new pictures.
- The clip travels inside the app, so `tools/build-ios.sh` sends both to Apple. To let testers open it, run the App Store page workflow with `clip` and the build number.
- `store/clip-card.png` and `store/clip-card.md` are for the App Clip section in App Store Connect.
- Its fonts are under the SIL Open Font Licence, see `ios/App/Clip/Fonts`.
