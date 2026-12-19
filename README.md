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

## Adding packages to the Expo app

Use `npx expo install <package>` from `apps/mobile` so you get versions that match the Expo SDK.

After adding or removing any package, rebuild the lockfile from the repo root:

```bash
npm run rebuild-lockfile
```

npm has a bug ([npm/cli#4828](https://github.com/npm/cli/issues/4828)) that drops the platform-specific builds of Rollup and esbuild whenever it updates the lockfile, and a fresh clone then can't run Vite or Vitest. The script rebuilds the lockfile in an empty folder, where the bug doesn't happen, and leaves your `node_modules` alone.
