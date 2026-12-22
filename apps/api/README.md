# Initiative Tracker API

A Node API that keeps the party roster and encounters in PostgreSQL. Built with Fastify, Zod and plain SQL through `pg`.

The mobile app doesn't use it yet; it still saves on the device.

## Running

You need PostgreSQL running locally. From the repo root:

```bash
npm run db:setup
```

This creates the `initiative_tracker` database and runs any new migrations. Then start the API at http://localhost:3000:

```bash
npm run api
```

Settings are environment variables, all optional:

| Name | Default |
|---|---|
| `DATABASE_URL` | `postgres://localhost:5432/initiative_tracker` |
| `TEST_DATABASE_URL` | `postgres://localhost:5432/initiative_tracker_test` |
| `HOST` | `127.0.0.1` (this computer only) |
| `PORT` | `3000` |

`npm test` creates the test database itself and **wipes it on every run**. It refuses any database whose name doesn't end in `_test`.

## Endpoints

| Method and path | What it does |
|---|---|
| `GET /health` | Checks that the API can reach the database |
| `GET /characters` | The party roster, sorted by name |
| `POST /characters` | Add a character |
| `PATCH /characters/:id` | Change some of a character's fields |
| `DELETE /characters/:id` | Remove a character (fights already going keep their copy) |
| `GET /encounters` | All encounters, most recently changed first |
| `POST /encounters` | Start an empty encounter |
| `GET /encounters/:id` | One encounter with its combatants |
| `POST /encounters/:id/actions` | Change an encounter: `{ "action": { "type": "nextTurn" }, "expectedVersion": 4 }` |
| `DELETE /encounters/:id` | Delete an encounter |

Errors always look like `{ "error": { "message": "…", "issues": […] } }`. `issues` is only there when the input was invalid (400).

## Database

```
characters ──< combatants >── encounters
                   │
                   └──< combatant_conditions
```

To change the tables, add a new numbered file to [migrations](migrations) and run `npm run db:setup`. Never edit a migration that has already run.

## Design decisions

- **One set of rules.** Changes to an encounter are the same actions the app uses, run through the same `encounterReducer` from `packages/shared`. The alternative, an endpoint per change with the rules in SQL, would mean keeping two versions of the rules in step.
- **Actions, not whole states.** If clients sent the whole encounter, the last one to save would erase everyone else's changes. Two damage actions sent at once both count.
- **A row lock per encounter.** An action locks its encounter (`SELECT … FOR UPDATE`) until it's saved, so actions on one encounter take turns while other encounters carry on.
- **`expectedVersion` stops doubles.** Damage from two people should both count, but "next turn" tapped on two phones should move one turn. Clients send the version they were looking at, and get a 409 if it's out of date. It also makes retrying after a lost response safe.
- **Only changed combatants are written.** The reducer returns the same object for anything it didn't touch, so `===` finds what changed.
- **Conditions have their own table** instead of a JSON column, so the database can check them. JSON would be simpler to read and write, but would accept anything.
- **Combatants copy the character's stats.** Editing or deleting a character doesn't rewrite a fight that's already going.
- **The database checks the limits too**, such as HP between 0 and max. The API checks first, so these only matter if the API has a bug.
- **Plain SQL, no ORM.** There are few queries, and locking and constraints are easier to see in SQL.

## Not handled yet

- **Sign-in.** Anyone who can reach the API can change everything, which is why it only listens on this computer by default.
- Live updates to other devices.
- Paging: the lists return everything, which is fine for one group.
