import type { TelegramClient } from "telegram"
import { Api } from "telegram"
import { TARGET_GROUPS } from "../groups"
import { getLeadMatch } from "../keywords"
import { getClient } from "./client"
import { sendLeadNotification } from "./notifier"

// How many recent messages to check when using the manual backfill endpoint.
const MESSAGES_TO_CHECK = 50

// Track already-notified message IDs to avoid duplicate notifications.
const notifiedIds = new Set<string>()
let isManualScrapeRunning = false

export function getGroupMeta(entity?: Api.TypeChat | Api.TypeUser): {
  groupName: string
  groupUsername: string | null
  groupId: string
  isPrivate: boolean
} {
  if (!entity) {
    return {
      groupName: "Unknown",
      groupUsername: null,
      groupId: "0",
      isPrivate: true,
    }
  }

  if (entity instanceof Api.Channel) {
    return {
      groupName: entity.title || "Unknown",
      groupUsername: entity.username ?? null,
      groupId: entity.id.toString(),
      isPrivate: !entity.username,
    }
  }

  if (entity instanceof Api.Chat) {
    return {
      groupName: entity.title || "Unknown",
      groupUsername: null,
      groupId: entity.id.toString(),
      isPrivate: true,
    }
  }

  return {
    groupName: "Unknown",
    groupUsername: null,
    groupId: "0",
    isPrivate: true,
  }
}

async function getSenderInfo(
  msg: Api.Message
): Promise<{
  senderName: string
  senderUsername: string | null
  senderId: string
}> {
  let senderName = "Unknown"
  let senderUsername: string | null = null
  let senderId = msg.senderId?.toString() ?? "0"

  try {
    const sender = await msg.getSender()

    if (sender instanceof Api.User) {
      senderName =
        [sender.firstName, sender.lastName].filter(Boolean).join(" ") ||
        "Unknown"
      senderUsername = sender.username ?? null
      senderId = sender.id.toString()
    } else if (sender instanceof Api.Channel) {
      senderName = sender.title || "Unknown Channel"
      senderUsername = sender.username ?? null
      senderId = sender.id.toString()
    }
  } catch {
    // Keep the fallback sender ID and still send the lead notification.
  }

  return { senderName, senderUsername, senderId }
}

/**
 * Checks one Telegram message and sends a lead notification if it matches.
 * Used by both the real-time listener and the manual backfill endpoint.
 */
export async function processLeadMessage(
  client: TelegramClient,
  msg: Api.Message,
  knownGroup?: Api.TypeChat | Api.TypeUser
): Promise<boolean> {
  const messageText = msg.message || msg.text || ""
  if (!messageText || messageText.trim().length < 8) return false

  const match = getLeadMatch(messageText)
  if (!match.isLead) return false

  const groupEntity =
    knownGroup ?? ((await msg.getChat()) as Api.TypeChat | Api.TypeUser | undefined)
  const { groupName, groupUsername, groupId, isPrivate } = getGroupMeta(groupEntity)

  const msgKey = `${groupId}:${msg.id}`
  if (notifiedIds.has(msgKey)) return false

  const { senderName, senderUsername, senderId } = await getSenderInfo(msg)

  await sendLeadNotification({
    groupName,
    groupUsername,
    groupId,
    isPrivate,
    senderName,
    senderUsername,
    senderId,
    messageText,
    messageId: msg.id,
    messageDate: new Date(msg.date * 1000),
    matchScore: match.score,
    matchedSignals: match.matchedSignals,
  })

  notifiedIds.add(msgKey)
  pruneNotifiedIds()
  return true
}

/**
 * Manual backfill of recent messages. Live detection uses NewMessage events.
 */
export async function scrapeGroups(): Promise<void> {
  if (TARGET_GROUPS.length === 0) {
    console.warn("No TARGET_GROUPS set in src/groups.ts")
    return
  }

  const client = await getClient()
  let totalLeads = 0

  console.log(
    `\nManual backfill: checking ${TARGET_GROUPS.length} groups at ${new Date().toLocaleTimeString()}`
  )

  for (const groupIdentifier of TARGET_GROUPS) {
    try {
      console.log(`  Checking ${groupIdentifier}...`)

      const entity = await client.getEntity(groupIdentifier)
      const { groupName, isPrivate } = getGroupMeta(
        entity as Api.TypeChat | Api.TypeUser
      )

      console.log(`     ${isPrivate ? "Private" : "Public"}: ${groupName}`)

      const messages = await client.getMessages(entity, {
        limit: MESSAGES_TO_CHECK,
      })

      let groupLeads = 0

      for (const msg of messages) {
        const sent = await processLeadMessage(
          client,
          msg as Api.Message,
          entity as Api.TypeChat | Api.TypeUser
        )
        if (!sent) continue

        groupLeads++
        totalLeads++

        // Small delay only for manual backfill, not for live events.
        await sleep(1000)
      }

      if (groupLeads === 0) {
        console.log("     No new leads")
      } else {
        console.log(`     ${groupLeads} leads sent`)
      }

      await sleep(2000)
    } catch (err: any) {
      console.error(`  Error scraping ${groupIdentifier}:`, err.message)
    }
  }

  console.log(`\nManual backfill complete: ${totalLeads} total leads sent\n`)
}

/**
 * Scrapes a single group on demand. Accepts username OR numeric group ID.
 */
export async function scrapeSingleGroup(groupIdentifier: string): Promise<number> {
  const client = await getClient()
  let leads = 0

  const entity = await client.getEntity(groupIdentifier)
  const messages = await client.getMessages(entity, { limit: MESSAGES_TO_CHECK })

  for (const msg of messages) {
    const sent = await processLeadMessage(
      client,
      msg as Api.Message,
      entity as Api.TypeChat | Api.TypeUser
    )
    if (!sent) continue

    leads++
    await sleep(1000)
  }

  return leads
}

export async function triggerManualScrape(): Promise<void> {
  if (isManualScrapeRunning) {
    throw new Error("Manual scrape already in progress")
  }

  isManualScrapeRunning = true
  try {
    await scrapeGroups()
  } finally {
    isManualScrapeRunning = false
  }
}

export function getIsManualScrapeRunning(): boolean {
  return isManualScrapeRunning
}

function pruneNotifiedIds() {
  if (notifiedIds.size <= 1000) return

  const arr = [...notifiedIds]
  arr.splice(0, arr.length - 1000).forEach((k) => notifiedIds.delete(k))
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}
