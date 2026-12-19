# Initiative Tracker

Tracks initiative, HP, AC and conditions for a D&D party.

## Layout

```
apps/mobile/      Expo app (iOS, Android, web) — the main app going forward
apps/web/         Original Vite web app, kept until the Expo app catches up
packages/shared/  Types, 5e conditions and combat rules shared by every app
```

## Running

Install once, from the repo root:

```bash
npm install
```

Expo app:

```bash
npm run mobile
```

Scan the QR code with the Expo Go app on your phone (same Wi-Fi as your computer). In that terminal, press `w` to open it in a browser or `i` for the iOS simulator (needs Xcode).

Old Vite app:

```bash
npm run web
```

Run the tests:

```bash
npm test
```

Typecheck everything:

```bash
npm run typecheck
```

## Saving

The Expo app saves the encounter on the device after every change, so it survives closing the app or reloading the page. It uses AsyncStorage on iOS and Android and the browser's localStorage on web, under the key `initiative-tracker/encounter`.

Screens never touch storage directly: they go through the `EncounterStore` interface in [apps/mobile/src/storage](apps/mobile/src/storage), so it can be swapped for an API-backed store later. The save format and its checks live in [packages/shared/src/savedEncounter.ts](packages/shared/src/savedEncounter.ts).

To start over, delete the app (or clear the site's data in the browser). If a save can't be read, the app starts empty and keeps the unreadable data under `initiative-tracker/encounter/unreadable`.

## Adding packages to the Expo app

Use `npx expo install <package>` from `apps/mobile` so you get versions that match the Expo SDK.
