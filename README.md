# TG Lead Scraper

Telegram group lead monitor for dev/project keywords. It uses a GramJS
`NewMessage` listener where Telegram pushes updates, plus a lightweight polling
fallback for public groups where push updates are not delivered to the session.

Built with Bun, ElysiaJS, and GramJS.

## How It Works

1. The app connects to Telegram through your MTProto user session.
2. It resolves groups from `src/groups.ts` once at startup.
3. GramJS listens for `NewMessage` updates from those groups.
4. A polling fallback checks the latest messages every 20 minutes.
5. Each message is checked against `src/keywords.ts`.
6. Matching messages are sent to your Telegram bot.

There is no 2-hour cron loop. Polling settings live in `src/groups.ts`, and the
`/scrape` endpoints are kept for manual backfill/testing.

Polling stores per-group message watermarks in `data/poller-state.json` so old
messages are not sent again after restarts.

## Setup

### 1. Get Telegram API credentials

- Go to https://my.telegram.org
- Log in with your phone number
- Open "API development tools"
- Create an app and copy `api_id` and `api_hash`

### 2. Create your notification bot

- Open Telegram and search `@BotFather`
- Send `/newbot`
- Copy the bot token

### 3. Get your personal chat ID

- Open Telegram and search `@userinfobot`
- Send `/start`
- Copy your chat ID

### 4. Install and configure

```bash
bun install
cp .env.example .env
```

Fill in `.env`:

```env
TG_API_ID=12345678
TG_API_HASH=abcdef1234567890abcdef1234567890
TG_SESSION=
BOT_TOKEN=123456789:AABBCCDDaabbccdd
MY_CHAT_ID=912345678
PORT=3000
```

Add target groups in `src/groups.ts`.

### 5. First run

```bash
bun run dev
```

On the first run, Telegram will ask for your phone number and OTP. After auth,
the app prints a `TG_SESSION` string. Put that value in `.env` so future
deployments can start without interactive login.

## API Endpoints

| Method | Route | Description |
| --- | --- | --- |
| GET | `/` | Health check |
| GET | `/status` | Listener and polling status |
| POST | `/scrape` | Manual backfill of recent messages from all groups |
| POST | `/scrape/:group` | Manual backfill for one group |

## Groups

Set target groups in `src/groups.ts`.

Public groups use the username without `@`:

```ts
export const TARGET_GROUPS = [
  "freelancehunt",
  "startup_jobs_dev",
  "webdev_jobs",
]
```

Private groups use the numeric group ID:

```ts
export const TARGET_GROUPS = [
  "-1001234567890",
]
```

For live updates from private groups, the Telegram user session must have access
to that group.

## Keywords

Edit `src/keywords.ts`. Matching is case-insensitive.

## Deploying

Railway can run this as a long-lived service. Add the same `.env` variables in
Railway Variables and make sure `TG_SESSION` is already set, because hosted
deployments cannot complete interactive OTP auth.
