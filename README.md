# CipherNode — secure messaging foundation

Minimal secure messaging foundation (web, mobile snippets, relay). This repository is intended for local development and research. Do NOT commit any private keys or service account JSON files.

Quick start

1. Install dependencies:
```bash
cd /home/kali/Desktop/secret
npm install
```

2. Place your Firebase service account JSON (downloaded from Firebase console) at:
```
config/firebase-service-account.json
```
This file is included in `.gitignore` and must NOT be committed to an open repository.

3. Start relay:
```bash
npm start
```

4. Run tests:
```bash
node test/test-relay.js
```

Publishing to GitHub (summary)

- Create a new GitHub repository (public) with a short name, e.g. `ciphernode`.
- Ensure `.gitignore` is present and `config/firebase-service-account.json` is excluded.
- If you committed secrets previously, remove them from history using `git rm --cached` and `git filter-repo` or BFG.
- Use the provided script `scripts/create_github_repo.sh` to create and push the repo (requires `gh` CLI and git).

Security notes

- Keep `config/firebase-service-account.json` private. For CI workflows, store service account JSON as encrypted GitHub Secrets and load at runtime.
- Do not store keys, passwords, or private data in source.

If you want, I can generate a migration script to move any local SQLite messages into Firestore and add a GitHub Actions workflow for CI. Tell me which you'd prefer.

CI & migration

- I added a GitHub Actions workflow `.github/workflows/ci.yml` that runs the relay test on push/PR. If you want the workflow to run Firestore-dependent steps, add the `FIREBASE_SERVICE_ACCOUNT` secret in your GitHub repo (set its value to the JSON contents of the service account).
- A migration script is available at `scripts/migrate_sqlite_to_firestore.js`. Run it locally after placing `config/firebase-service-account.json` and ensuring `ciphernode.sqlite` exists in the repo root:

```bash
npm run migrate-firestore
```

Security reminder: never commit `config/firebase-service-account.json`. Use GitHub Secrets for CI.
# CipherNode

CipherNode is a secure messaging foundation built around numeric UIDs, local SQLite storage, WebSockets, and local-first file encryption.

## Included Foundation

- `sql/schema.sql` contains the canonical SQLite schema.
- `web/` contains the responsive HTML5/CSS3/Vanilla JavaScript client shell and desktop-oriented SQLite/crypto helpers.
- `mobile/` contains Kotlin and Java foundation code for Android-style local storage, crypto, and ephemeral purge workers.
- `server.cjs` is a UID-routing WebSocket relay and static file server for the desktop/web client.

## Security Model

- Users are identified by randomly generated numeric UIDs.
- Message and file content is encrypted locally before network transit.
- File payloads are sanitized before encryption.
- Ephemeral messages are purged from local storage after read + TTL expiry.

## Notes

- Run `npm install` once, then `npm start` to launch the relay on `ws://127.0.0.1:8787/ciphernode` and serve the web client.
- The browser UI uses WebCrypto for local encryption and a WebSocket transport for live events.