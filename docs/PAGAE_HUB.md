# Pagae Hub: accounts, community, Efai sync

The server half of the member account. One account works in the app and on the web page. Reading, notes, the 3D book and the Efai tab need no account.

| Part | Where |
|---|---|
| Server | `efeerzurum-site/public/api/pagae/` (`index.php` routes, `_core.php` database, sessions, limits, pictures) |
| Web page | `efeerzurum-site/public/pagae-hesap/` (own folder, no build step, not linked from the site's menus) |
| App | `web/js/account.js`, `web/js/chatsync.js`, `web/js/pejo.js`, `net/Net.kt`, `net/SecretStore.kt` |
| Tests | `efeerzurum-site/tests/pagae-hub.test.mjs`, `tests/suites/34_social.js` |

The community's working name is **Pejo**, held in one constant (`L.SOCIAL` in `account.js`).

## Why PHP on the existing host

efeerzurum.com.tr runs on cPanel and already has a small PHP API. The hub uses the same private data folder outside `public_html`, so there is no new provider, no new bill and no second Efai. The Efai chat itself still goes to the existing Efai service.

## Configuration

Nothing is required for a first start: the database (SQLite) and the key are created on the first request. Optional keys in the site's private `config.php`:

| Key | Meaning |
|---|---|
| `pagae_mods` | list of the moderators' confirmed email addresses |
| `pagae_mail` | sender of the codes, default `no-reply@` the domain |
| `pagae_db` | `dsn`, `user`, `pass` for MySQL instead of SQLite |
| `pagae_off` | `true` closes the service; the app says so and keeps working |

Requirements: PHP 7.4 or newer with `pdo_sqlite` (or `pdo_mysql`), `gd`, `mbstring`, `openssl`, and a working `mail()`.

Back up `pagae.sqlite`, `pagae-media/` and `pagae.key` together. Without the key the session and code hashes and the encrypted conversations are unreadable.

## Deployment

1. Back up `public_html` and the private data folder.
2. Upload `api/pagae/` and `pagae-hesap/`. No existing file changes.
3. Set `pagae_mods` and `pagae_mail` in the private `config.php`.
4. Check `POST /api/pagae/index.php?r=status`, then register one account and confirm that the email arrives.
5. The app asks for `status` at most once a day. When it is open the community tab appears; until then the tab shows the profile as before.

## Sessions

- Passwords are hashed with Argon2id, or bcrypt where Argon2id is missing. The app never keeps one.
- The access token lasts 1 hour. The refresh token lasts 60 days and changes on every use. If an old one is used later than a minute after its replacement, that session ends.
- The database holds only keyed hashes of tokens and codes.
- On the phone the refresh token is encrypted with an Android Keystore key. On the web page it stays in `sessionStorage` and ends with the tab.
- Changing or resetting the password ends all other sessions.

**No Google or other OAuth sign-in yet.** It needs a Google Cloud client and a consent screen that belong to the owner. The `pg_users` row is independent of the way in, so a provider table can be added without moving accounts.

## Data

| Table | Holds | Deleted with the account |
|---|---|---|
| `pg_users` | address, username, name, bio, photo name, preferences | yes |
| `pg_sessions`, `pg_codes` | hashed tokens and codes | yes |
| `pg_posts`, `pg_comments`, `pg_lists` | what members publish | yes |
| `pg_likes`, `pg_saves`, `pg_follows`, `pg_blocks`, `pg_notices` | relations | yes |
| `pg_chats` | Efai conversations, AES-256-GCM, only with consent | yes |
| `pg_reports` | reports and copyright notices | yes |
| `pg_rate` | counters with daily changing address hashes | expire |

Shared albums have tables of their own (`_album.php`) and files under `pagae-media/`; see `ALBUMS.md`. All of it is deleted with the account.

Book files, file names and paths are never sent. Pictures are decoded and written again on the server, so nothing of the original file or its metadata remains.

## Rules enforced on the server

Hiding a button is not protection, so every route checks for itself:

- One function decides who may see a post (public, followers, private account, blocks, hidden, suspended).
- A quote has at most 400 characters. From one book a member can share at most 4,000 quoted characters and 10 pictures in 30 days.
- 30 posts a day, 6 in an account's first two days. Links are limited, and refused in new accounts.
- Three reports from confirmed accounts older than a day hide a post until a moderator has looked.
- Moderators can keep, remove, suspend and restore. Rights holders can send a notice without an account.
- Requests from other web origins are refused.

## Efai conversations on several devices

Off until the member switches it on. Each conversation has a revision number.

- **Both devices added messages:** the messages are merged in order of time.
- **Deleted on one, continued on the other:** the continued one stays.
- **Copies wiped or switched off:** the server copies go, the conversations on each phone stay.
- **Offline:** everything works locally and is sent at the next chance.

The server encrypts the copies with its own key. This protects a stolen database file, not against someone who controls the whole server; it is not end-to-end encryption.

## Tests

```
PHP=/path/to/php node tests/pagae-hub.test.mjs          # in efeerzurum-site
PAGAE_PHP=/path/to/php node tests/run.js Social         # in Pagae; also "Account" and "Efai conversations"
```

Without PHP the second set prints `NOT RUN` and is not counted.

## Not covered

- MySQL is written for but has not been run against a real MySQL server.
- Mail delivery (SPF, DKIM, spam folder) can only be checked on the live host.
- There are no push notifications: news is checked only while the app is open, to spare the battery.
- Pictures are not screened automatically; reports and moderators handle them.
