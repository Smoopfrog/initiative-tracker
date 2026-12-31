# Initiative Tracker

Tracks initiative, HP, AC and conditions for a D&D party.

## Layout

```
apps/mobile/      Expo app (iOS, Android, web) — the main app going forward
apps/api/         Node API with PostgreSQL, used by the Expo app
apps/web/         Original Vite web app, kept until the Expo app catches up
packages/shared/  Types, 5e conditions and combat rules shared by every app
```

## Running

Install once, from the repo root:

```bash
npm install
```

The API, which the Expo app needs (PostgreSQL must be running locally; see [apps/api/README.md](apps/api/README.md)). Set up the database once, and again when there are new migrations or monsters:

```bash
npm run db:setup
```

```bash
npm run api
```

Expo app, in a second terminal:

```bash
npm run mobile
```

Scan the QR code with the Expo Go app on your phone (same Wi-Fi as your computer). In that terminal, press `w` to open it in a browser or `i` for the iOS simulator (needs Xcode).

Old Vite app:

```bash
npm run web
```

Run the tests (the API's need PostgreSQL too):

```bash
npm test
```

Typecheck everything:

```bash
npm run typecheck
```

## Accounts and saving

The Expo app needs the API running. Each person signs in with a username and password, and sees their own library and encounters, plus the live encounter of any campaign they've joined.

Changes show on screen at once and are then sent to the API one at a time, in order:

- **No connection:** a banner appears, and the changes wait and are retried every few seconds. They're only kept in memory, so closing the app before it reconnects loses them.
- **A retry** carries the same ID as the first try. If that one did get through, the API doesn't make the change again, so damage is never applied twice.
- **A refused change** is undone on its own. Later changes are replayed on top of what the server has now.

Changes from other devices arrive over a WebSocket:

- **An update that arrives while a change is being sent waits for the answer.** It may already include that change, and showing both would count it twice.
- **A lost connection** is retried after 1 second, then less often, up to every 15. A banner appears if it takes more than 5 seconds. Hearing nothing for a minute counts as lost, because a dead connection doesn't always say so.
- **In the background** the connection is closed, and reopened on return.

The logic is in [createSyncedStore.ts](apps/mobile/src/sync/createSyncedStore.ts), which knows nothing about React or HTTP, [createLiveConnection.ts](apps/mobile/src/sync/createLiveConnection.ts), which keeps the WebSocket open, and [appRemote.ts](apps/mobile/src/state/appRemote.ts), which turns actions into API calls. The library and the encounter share one queue, so a new character always reaches the server before a combatant linked to them.

The sign-in token is kept in the iOS Keychain or Android Keystore. On web it's in localStorage, because browsers have nothing safer that scripts can use.

If the device has data saved from before accounts existed, an empty account is offered it after signing in.

### The library

The DM's library holds the party and any NPCs, saved between fights. Each campaign has its own party; NPCs are shared by all of them. **Add party** puts in every player character who isn't there yet. **Add** picks how many of each saved NPC or rulebook monster to put in, or makes a new combatant. Monsters are searched in the app itself, because the whole list is small and only downloads once. Each one rolls its own initiative and gets a number if it shares a name. Before combat, **Enter initiative** lists everyone on one screen to type or roll their totals; an empty box keeps the number that combatant has, including one a player has just set. Fights keep a copy of the stats, so editing the library never changes one that's going.

### Playing together

1. **The DM** saves the players' characters under **Library**, adds them to the encounter, then opens **Campaign** from the menu for a join code.
2. **Each player** creates an account, opens **Campaign** from the menu, then taps **Switch or join**, and enters the code.
3. They pick one of their own characters, which brings it into the current fight, or one the DM saved for them. Someone who isn't in the fight yet can join it themselves. Joining and picking are for the whole campaign, not one encounter. NPCs can't be picked. A player character made straight in a fight joins the party with **Save to party** on their page. If the DM switches one to an NPC in the fight, nobody can play them until they're switched back.

The **Campaign** page has the encounters, players and join code. The DM can prepare any number of fights there, and run more than one campaign. Players only see one at a time, and a new one stays hidden until the DM taps **Show to players**. That one can't be deleted, so players always have something to look at.

When the DM shows another fight, players' phones move to it by themselves. A phone that was closed or offline catches up when it's back.

**Your characters** belong to the player, not to a campaign. They're made under **Your characters** on the Campaigns screen (or in the DM's menu), and the same one can be played in any number of campaigns, with its own HP in each fight. The DM sees them in the Library but can't change or delete them there.

The list scrolls to whoever is up, and the bar below it shows who's next. Players follow the turn order and change their own character: HP, conditions, initiative, name and stats. Changes to the name and stats are saved to the character too, so they last beyond the fight. Monsters show only as healthy, bloodied or down.

**Campaign settings**, in the DM's menu, change some of this for each campaign: a health bar for monsters, without numbers; whether players see monsters' conditions and each other's HP; whether players manage their characters (bringing their own, joining the fight and changing stats); and whether downed monsters are skipped.

The API enforces this and never sends the numbers; the app only hides buttons that wouldn't work. The app reopens the encounter that was open last. On a new device, someone who only plays gets the one they joined.

### Finding the API

The app uses port 3000 on the computer it was loaded from. To use an API somewhere else, set `EXPO_PUBLIC_API_URL`. On a phone, that means being on the same Wi-Fi as your computer; Expo's `--tunnel` mode only covers the app, not the API.

## Adding packages to the Expo app

Use `npx expo install <package>` from `apps/mobile` so you get versions that match the Expo SDK.
