/**
 * Telegram groups to monitor in real time.
 *
 * Public groups: use username without @
 * Private groups: use numeric group ID with the minus sign
 */
export const TARGET_GROUPS = [
  "webdevelopergroups",
  "Web_developersz",
  "reactjs2020",
  "ReactNativeRN",
  "reactjs_nodejs",
  "flutterappdevelopers",
  "devs",
  "tgx_dev",

  // "-1001234567890",
];

// Keep false in production; per-message logs get noisy with many groups.
export const LOG_INCOMING_MESSAGES = false;

// Logs every NewMessage event GramJS receives, before target-group filtering.
export const DEBUG_ALL_NEW_MESSAGE_EVENTS = false;

// Set true while testing by sending messages from your own Telegram account.
// For production lead monitoring, set this back to false.
export const INCLUDE_OWN_MESSAGES = false;

// Live Telegram updates are delivered for chats the session account has joined.
// Keep this true to auto-join public target groups/channels at startup.
export const AUTO_JOIN_TARGET_GROUPS = true;

// Fallback polling catches public group messages when Telegram does not push
// NewMessage updates to this session.
export const POLLING_ENABLED = true;
export const POLLING_INTERVAL_SECONDS = 20 * 60;
export const POLLING_MESSAGES_PER_GROUP = 20;
export const POLLING_DELAY_BETWEEN_GROUPS_MS = 1500;
export const POLLING_SKIP_EXISTING_ON_FIRST_RUN = true;
