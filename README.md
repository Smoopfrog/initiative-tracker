# Initiative Tracker

Tracks initiative, HP, AC and conditions for a D&D party.

## Layout

```
apps/mobile/      Expo app (iOS, Android, web) — the main app going forward
apps/api/         Node API with PostgreSQL (not used by the app yet)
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

API (needs PostgreSQL running locally; see [apps/api/README.md](apps/api/README.md)):

```bash
npm run db:setup
```

```bash
npm run api
```

Run the tests (the API's need PostgreSQL too):

```bash
npm test
```

Typecheck everything:

```bash
npm run typecheck
```

## Saving

The Expo app saves two things on the device after every change, so they survive closing the app or reloading the page:

| What | Key |
|---|---|
| The current encounter | `initiative-tracker/encounter` |
| The party roster (saved player characters) | `initiative-tracker/roster` |

It uses AsyncStorage on iOS and Android and the browser's localStorage on web.

Screens never touch storage directly. Each piece of state is a reducer wrapped by `createSavedState` ([apps/mobile/src/state](apps/mobile/src/state)), which loads it at startup and saves every change through a `Store` interface ([apps/mobile/src/storage](apps/mobile/src/storage)). That interface can be swapped for an API-backed store later. The save formats and their checks live in [packages/shared/src/savedEncounter.ts](packages/shared/src/savedEncounter.ts) and [savedRoster.ts](packages/shared/src/savedRoster.ts).

To start a fight over, use **Clear monsters** (keeps the party) or **Clear everyone** at the bottom of the encounter. If a save can't be read, the app starts empty and keeps the unreadable data under the same key plus `/unreadable`.

## Adding packages to the Expo app

Use `npx expo install <package>` from `apps/mobile` so you get versions that match the Expo SDK.
