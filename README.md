# Rule Runner

A phone lane runner where you think while you run. A parcel runs down a mail belt, and only the postage stamp that fits the current rule is safe. The rule changes every 4 or 5 gates. The same code runs in the browser (`site/index.html`, no build step) and as an iPhone app (`ios/`).

## Files
- `site/rules.js`: the 25 rules, the course generator, speed and difficulty (`speedAt`, `gapAt`)
- `site/game.js`: 3D world, controls, scoring, outfits, screens
- `site/audio.js`: music and effects, made in code
- `site/native.js`: saved progress and vibration in the iPhone app
- `tools/rename.js`: changes the game's name and bundle id everywhere
- `tools/make-icon.js`: takes the app icon and launch screen from the game
- `tools/build-ios.sh`: the Mac build steps
- `.github/workflows/iphone.yml`: tests, builds and sends the app to TestFlight

Run `npm ci`, then `npm run build` and `npm test`.

## Send it to TestFlight
Every push to `main` is tested, built on a GitHub Mac and sent to TestFlight. Set this up once:

1. [Register an App ID](https://developer.apple.com/account/resources/identifiers/list) with the bundle id `com.samirovsky.rulerunner`.
2. [Add a new iOS app](https://appstoreconnect.apple.com/apps) with that bundle id.
3. In this repository's [Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) (or in an environment named `prod`), add `ASC_KEY_P8` (the full text of the App Store Connect key file, a team key with Admin access), `ASC_KEY_ID` and `ASC_ISSUER_ID`.
4. In Actions, open iPhone app and press Run workflow.

Until the secrets exist, the pipeline only checks that the app builds. Never commit the key file: this repository is public.

## Before the public App Store release
Fill in `SUPPORT_EMAIL` in `store/privacy.html`, publish that page, then run the workflow with `public`.

## Licences
three.js 0.160.0 is under the MIT licence (`THREE-LICENSE`). The Grandstander font is under the SIL Open Font Licence (`FONT-LICENSE`).
