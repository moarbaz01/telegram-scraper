import { TelegramClient } from "telegram"
import { StringSession } from "telegram/sessions"
import * as readline from "readline"

const API_ID = parseInt(process.env.TG_API_ID || "0")
const API_HASH = process.env.TG_API_HASH || ""
const SESSION_STRING = process.env.TG_SESSION || ""

let client: TelegramClient | null = null

/**
 * Prompts for input in terminal — used only during first-time auth.
 */
function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.trim())
    })
  })
}

/**
 * Returns a connected TelegramClient (singleton).
 * On first run (no session string), it will ask for phone + OTP in terminal.
 * After that, save the printed session string to TG_SESSION in .env.
 */
export async function getClient(): Promise<TelegramClient> {
  if (client) return client

  if (!API_ID || !API_HASH) {
    throw new Error("TG_API_ID and TG_API_HASH are required. Get them from https://my.telegram.org")
  }

  const session = new StringSession(SESSION_STRING)

  client = new TelegramClient(session, API_ID, API_HASH, {
    connectionRetries: 5,
  })

  await client.start({
    phoneNumber: async () => {
      console.log("\n📱 First time setup — enter your Telegram phone number:")
      return await prompt("Phone number (with country code, e.g. +917001234567): ")
    },
    password: async () => {
      return await prompt("2FA password (if enabled): ")
    },
    phoneCode: async () => {
      return await prompt("Enter the OTP code sent to your Telegram app: ")
    },
    onError: (err) => {
      console.error("❌ Telegram auth error:", err)
    },
  })

  // Print session string so you can save it to .env as TG_SESSION
  const sessionString = (client.session as StringSession).save()
  if (!SESSION_STRING) {
    console.log("\n✅ Auth successful! Copy this to your .env as TG_SESSION:")
    console.log("─".repeat(60))
    console.log(sessionString)
    console.log("─".repeat(60))
    console.log("(This avoids re-auth on every restart)\n")
  }

  console.log("✅ Telegram MTProto client connected")
  return client
}

export async function disconnectClient() {
  if (client) {
    await client.disconnect()
    client = null
  }
}
