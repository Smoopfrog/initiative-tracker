# Initiative Tracker API

A Node API that keeps the party roster and encounters in PostgreSQL. Built with Fastify, Zod and plain SQL through `pg`.

## Running

You need PostgreSQL running locally. From the repo root:

```bash
npm run db:setup
```

This creates the `initiative_tracker` database, runs any new migrations and loads the monsters. Then start the API at http://localhost:3000:

```bash
npm run api
```

Settings are environment variables, all optional:

| Name | Default |
|---|---|
| `DATABASE_URL` | `postgres://localhost:5432/initiative_tracker` |
| `TEST_DATABASE_URL` | `postgres://localhost:5432/initiative_tracker_test` |
| `HOST` | `0.0.0.0` (anything on your network; use `127.0.0.1` for this computer only) |
| `PORT` | `3000` |
| `CORS_ORIGINS` | `http://localhost:8081` (web pages allowed to call the API, separated by commas) |

`npm test` creates the test database itself and **wipes it on every run**. It refuses any database whose name doesn't end in `_test`.

## Endpoints

| Method and path | What it does |
|---|---|
| `GET /health` | Checks that the API can reach the database |
| `POST /auth/sign-up` | Create an account; returns a token |
| `POST /auth/sign-in` | Returns a token |
| `GET /auth/me` | Who the token belongs to |
| `POST /auth/sign-out` | Cancel the token |
| `GET /my-characters` | The characters you play, which aren't part of any campaign, and where each one is played |
| `PUT /my-characters/:id` | Create one, or replace it |
| `GET /characters` | The DM's library: player characters, including ones players brought (with a `player`), and NPCs, sorted by name. With `?campaignId=…`, only that campaign's party and the NPCs |
| `POST /characters` | Add a character (`kind` is `pc` or `npc`, and can't change later). A player character joins the party of `campaignId`, or else of your first campaign |
| `PATCH /characters/:id` | Change some of a character's fields |
| `DELETE /characters/:id` | Remove a character (fights already going keep their copy) |
| `GET /campaigns` | The `campaigns` you run, and the ones you `joined` as a player |
| `POST /campaigns` | Start a campaign, with an empty encounter in it |
| `PATCH /campaigns/:id` | Change a campaign's `name`, or any of its `settings` |
| `DELETE /campaigns/:id` | Delete a campaign with its encounters and party |
| `GET /encounters` | Your own `encounters`, and the live one of each campaign you `joined` |
| `POST /encounters` | Start an empty encounter, in the campaign given by `campaignId` or else your first |
| `GET /encounters/:id` | One encounter with its combatants, and your `role` in it. Players don't get monsters' numbers |
| `POST /encounters/:id/actions` | Change an encounter: `{ "actionId": "<new uuid>", "action": { "type": "nextTurn" }, "expectedTurn": { "round": 1, "activeCombatantId": "…" } }` |
| `GET /encounters/:id/live` | A WebSocket that sends the encounter when it opens and after every change |
| `PATCH /encounters/:id` | Rename an encounter |
| `POST /encounters/:id/go-live` | Show it to the campaign's players, instead of the one they had |
| `DELETE /encounters/:id` | Delete an encounter, unless players can see it (409) |
| `POST /campaigns/:id/join-code` | For the DM: make a join code, or replace it so the old one stops working |
| `GET /campaigns/:id/sharing` | For the DM: the code and who has joined |
| `POST /join` | Join a campaign: `{ "code": "ABCD-EFGH" }` |
| `GET /campaigns/:id/characters` | The campaign's party and who plays each one |
| `PUT /campaigns/:id/my-character` | A player picks who they play: `{ "characterId": "…" }`, or `null` for nobody. Their own character joins the live encounter too |
| `POST /campaigns/:id/my-character/join-fight` | Adds the character a player picked to the live encounter |
| `DELETE /campaigns/:id/members/:userId` | The DM removes a player, or a player leaves |
| `GET /monsters` | Every monster in the free 2024 rules, sorted by name |
| `POST /import` | Move a party and fight saved on a device into the account |

Everything except health, sign-up and sign-in needs an `Authorization: Bearer <token>` header.
Errors always look like `{ "error": { "message": "…", "issues": […] } }`. `issues` is only there when the input was invalid (400).

## Live updates

Connect to `ws://localhost:3000/encounters/:id/live` and send `{ "type": "signIn", "token": "…" }` within 5 seconds. The server then sends:

- `{ "type": "encounter", "encounter": { … } }`: the same thing `GET /encounters/:id` returns, on connecting and after every change.
- `{ "type": "ping" }` every 25 seconds. A client that hears nothing for longer has lost its connection.

It closes with 4401 (sign in again), 4404 (the encounter is gone, the DM moved on to another one, or you were removed), 4408 (no sign-in message came in time) or 1011 (a server problem). For the last two, reconnect. After 4404, `GET /campaigns` says which encounter to open instead, if any.

## Database

```
users ──< sessions
users ──< characters
users ──< campaigns ──< encounters

campaigns ──< campaign_members >── users
campaigns ──< characters (the DM's party; NPCs and players' own have no campaign)
campaign_members >── characters (who each player plays there)

characters ──< combatants >── encounters
                   │
                   └──< combatant_conditions

encounters ──< applied_actions
```

To change the tables, add a new numbered file to [migrations](migrations) and run `npm run db:setup`. Never edit a migration that has already run.

## Monsters

[data/monsters.json](data/monsters.json) holds the 331 monsters in the free 2024 rules (SRD 5.2), which is only part of the Monster Manual. `npm run db:setup` makes the `monsters` table match it.

To refresh the file from [Open5e](https://open5e.com), run this from the repo root, look over the diff, then run `npm run db:setup` again:

```bash
npm run monsters:download
```

The SRD's license (CC BY 4.0) requires credit, which is the `attribution` text in the file.

## Design decisions

- **One set of rules.** Changes to an encounter are the same actions the app uses, run through the same `encounterReducer` from `packages/shared`. The alternative, an endpoint per change with the rules in SQL, would mean keeping two versions of the rules in step.
- **Actions, not whole states.** If clients sent the whole encounter, the last one to save would erase everyone else's changes. Two damage actions sent at once both count.
- **A row lock per encounter.** An action locks its encounter (`SELECT … FOR UPDATE`) until it's saved, so actions on one encounter take turns while other encounters carry on.
- **`expectedTurn` stops doubles.** Damage from two people should both count, but "next turn" tapped on two phones should move one turn. Clients send the turn they were looking at, and get a 409 if it has moved on. Checking the encounter's version instead would refuse the DM's tap every time a player had just changed their HP.
- **Every change has an ID, so retries are safe.** If the answer to a request is lost, the client can't tell whether the change was made. It sends the same `actionId` again, and the API makes the change only if it hasn't seen that ID. The ID is saved in the same transaction as the change, so there's never one without the other. A version number can't do this job once several people are making changes: it also moves when someone else does something, so a retry would be refused even though its change was never made. IDs are kept for a week.
- **Only changed combatants are written.** The reducer returns the same object for anything it didn't touch, so `===` finds what changed.
- **Conditions have their own table** instead of a JSON column, so the database can check them. JSON would be simpler to read and write, but would accept anything.
- **Combatants copy the character's stats.** Editing or deleting a character doesn't rewrite a fight that's already going.
- **The database checks the limits too**, such as HP between 0 and max. The API checks first, so these only matter if the API has a bug.
- **Random session tokens, not JWTs.** Each request looks the token up, which costs one quick query but means signing out really cancels it. A JWT stays valid until it expires.
- **Passwords use scrypt, tokens use SHA-256.** Passwords are guessable, so their hash has to be slow. Tokens are long and random, so a fast hash is enough.
- **Someone else's data answers 404, not 403**, so the API doesn't confirm that an id exists.
- **Campaign settings are applied here, not in the app.** With party HP turned off, for example, the numbers aren't sent at all. A monster's health bar is rounded up to the nearest 10%, because an exact share plus the damage of one hit would give away its max HP.
- **Monster stats never reach a player's phone.** Hiding them only on screen would leave them in the response for anyone who looks. Every encounter leaves the API through one function, `toResponse`, which cuts it down for players.
- **WebSockets only send updates out.** Changes still go over HTTP, which already has validation, status codes and safe retries. Over a socket, all of that would have to be built again.
- **Updates carry the whole encounter, not the change.** It is small, and a missed update is fixed by the next one. Players also could not replay a change to a monster whose numbers they do not have.
- **One send at a time per encounter.** Changes made during a send are merged into one more send, so a burst does not load the encounter once per change.
- **Every send checks access again**, so a removed player is cut off by the same code that sends updates.
- **The token goes in the first message.** Browsers cannot add headers to a WebSocket, and a token in the address would end up in logs.
- **The server checks permissions, whatever the app shows.** `canPlayerDo` in `packages/shared` decides, so the app can use the same rule to hide buttons. A player gets a 403 rather than a 404 here, because they already know the encounter exists.
- **A player's edits to their character are kept.** They mean a level up, not a one-fight change, so the name and stats are saved to the character in the same transaction as the fight. The DM's own edits stay in the fight, because that's where one-off changes belong.
- **A player's own character belongs to them, not to a campaign.** `campaign_members` says who plays what where, so one character can be in many campaigns, and it outlives all of them. The DM can use it in fights while its player is in the campaign, but only the player can change or delete it. Picking it and joining the fight happen in one transaction.
- **Players belong to a campaign, not an encounter**, so they join and pick a character once. They can only open its live encounter, and the API answers 404 for the others, so a fight the DM is still preparing stays secret.
- **Each campaign has its own party, but NPCs are shared.** A goblin is the same in every campaign, while two groups' characters shouldn't mix. The database checks that NPCs never have a campaign. A player character without one belongs to a player.
- **Every encounter is in a campaign**, and the first one is made automatically. Allowing encounters without one would mean two ways to share and check access.
- **The live encounter can't be deleted**, so players are never left with nothing. Going live and deleting lock the same row, so one always sees what the other did.
- **Locks are always taken in the same order**, encounter first and campaign second, so two requests can't end up waiting for each other.
- **Access is checked after locking the encounter and its campaign**, so once a player is removed, none of their changes can still get in.
- **Removing a player also resets the join code**, because they still know the old one. Joining locks the campaign while it checks the code, so nobody can slip back in while they are being removed.
- **Join codes are random, not chosen**, and there are about 850 billion of them, so guessing one is hopeless. They skip letters that look alike, such as O and 0.
- **Monsters are copied, not fetched live.** Their stats rarely change, and a fight shouldn't depend on another site being up. The copy can go out of date, so there's a command to refresh it. Keeping it in the repo means a new setup doesn't need Open5e, and changes can be reviewed.
- **The app searches the monsters, not the API.** The list is about 50 KB and rarely changes, so sending it once makes every search instant. With thousands of long entries, the API would search and send a page at a time.
- **Plain SQL, no ORM.** There are few queries, and locking and constraints are easier to see in SQL.

## Not handled yet

- **Running more than one copy of the API.** Each copy only knows its own connections, so they would need Postgres `LISTEN/NOTIFY` or Redis to tell each other about changes.
- **HTTPS.** Passwords cross your Wi-Fi unencrypted. Put the API behind HTTPS before using it over the internet.
- **Limiting sign-in attempts**, password resets, and closing sign-up to strangers on your network.
- Paging: the lists return everything, which is fine for one group.
