# App Store page

The **App Store page** workflow on GitHub reads this file and `app-store.json`, and fills in App Store Connect. It never submits the app.

- **Name (30 max):** Rule Runner
- **Subtitle (30 max):** Beat the rule before the gate
- **Second category:** Entertainment
- **Category:** Games, with Action and Puzzle
- **Keywords (100 bytes max):** brain,logic,reflex,lane,endless,focus,memory,stamps,mail,parcel,offline,numbers,shapes,swipe
- **Promotional text (170 max):** Read the rule, pick the stamp, keep running. The rule changes at every gate, so your eyes and your thumbs both have to keep up. How far can you carry the mail?
- **Price:** free, in every country except mainland China and Vietnam, which want a local licence for games
- **Copyright:** the year and the owner's name, in `app-store.json`
- **Links:** in `app-store.json`
- **Screenshots:** `store/screenshots/6.9-inch` and `6.3-inch`. Show the game being played

## Description
You are a parcel with legs, and the mail won't wait. Three stamps block the belt, and only the one that fits the rule lets you through. Then the rule changes.

- 25 kinds of rules, from "Yellow stamps" to "The highest even number"
- Swipe to change lanes, jump and duck. Tap to dash when you're sure
- A daily route that is the same for everyone
- Six outfits to unlock with the gold stamps you collect as you run
- A slower pace, and colour names on the stamps if some colours look alike

Free to play, with ads. Optional purchases: Rule Runner Plus removes the banner and full-screen ads, gives a free second chance every run and adds two exclusive outfits. You can also buy second chances and gold stamps. Your progress stays on your iPhone.

## Notes for App Review
No account is needed. Progress is stored on the device.

How to see the main idea: press Run. A rule appears at the top, such as "Yellow stamps". Swipe left or right so the parcel runs through the one stamp that fits it. After 4 or 5 gates the rule changes, and later rules compare numbers or use memory. Swipe up to jump, down to duck, and tap to dash.

Settings has a slower pace, and an option that writes the colour name on each stamp.

Ads: a banner on the start screen only, and a full-screen ad between rounds, never during play. An optional video gives one second chance. "Privacy and ads", in Settings, has the privacy policy, the ad choices and a way to report an ad.

Purchases: press Shop on the start screen. Rule Runner Plus is a one-time purchase: no banner or full-screen ads, a free second chance every run and two exclusive outfits. Packs of 5 or 20 second chances let the player keep running after the last life, once per run. 500 gold stamps buy outfits. Nothing bought is random. New players start with 3 second chances. "Restore purchases" is at the bottom of the shop.

## Before this is sent
- Check that the ads and purchases above match the finished build.
- If anything bought has a random result, change `lootBox` in the age rating to true.

## Age rating
The answers are in `app-store.json`, and are sent only once `ageRatingConfirmed` is true. The parcel bumps into crates and gets patched with tape, so violence is "none". Advertising is "yes". Everything else is "none" or "no".

## App privacy answers
Apple has no API for these, so they are entered by hand in App Store Connect, under App Privacy. The game itself collects nothing. These are for the version with AdMob ads and come from [Google's list](https://developers.google.com/admob/ios/privacy/data-disclosure).

- **Do you collect data?** Yes
- **Data types:** Coarse Location, Device ID, Product Interaction, Advertising Data, Crash Data, Performance Data
- **Used for:** Third-Party Advertising and Analytics, for each of them
- **Linked to the user:** Crash Data no, the others yes
- **Used to track the user:** No, if ads are non-personalised and the app never asks for tracking permission. Before answering, compare this with the privacy report Xcode makes for the finished build.
