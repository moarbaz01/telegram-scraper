import { Api, type TelegramClient, utils } from "telegram"
import { NewMessage, type NewMessageEvent } from "telegram/events"
import {
  AUTO_JOIN_TARGET_GROUPS,
  DEBUG_ALL_NEW_MESSAGE_EVENTS,
  INCLUDE_OWN_MESSAGES,
  LOG_INCOMING_MESSAGES,
  TARGET_GROUPS,
} from "../groups"
import { getClient } from "./client"
import { getGroupMeta, processLeadMessage } from "./scraper"

type LiveStatus = {
  isListening: boolean
  targetGroups: string[]
  resolvedGroups: string[]
  leadsSent: number
  lastLeadAt: string | null
  lastEventAt: string | null
}

let isListening = false
let eventBuilder: NewMessage | null = null
let handler: ((event: NewMessageEvent) => Promise<void>) | null = null
let resolvedGroups: string[] = []
let monitoredChatIds = new Set<string>()
let monitoredChatLabels = new Map<string, string>()
let leadsSent = 0
let lastLeadAt: string | null = null
let lastEventAt: string | null = null

export async function startLiveListener(): Promise<LiveStatus> {
  if (isListening) return getLiveListenerStatus()

  if (TARGET_GROUPS.length === 0) {
    console.warn("No TARGET_GROUPS set in src/groups.ts; live listener not started")
    return getLiveListenerStatus()
  }

  const client = await getClient()
  await client.invoke(new Api.updates.GetState())

  resolvedGroups = []
  monitoredChatIds = new Set()
  monitoredChatLabels = new Map()

  for (const groupIdentifier of TARGET_GROUPS) {
    try {
      const entity = (await client.getEntity(groupIdentifier)) as
        | Api.TypeChat
        | Api.TypeUser
      const meta = getGroupMeta(entity)
      const peerId = utils.getPeerId(entity)
      const label = meta.groupUsername ? `@${meta.groupUsername}` : meta.groupName

      await ensureJoined(client, entity, label)
      await logMembership(client, entity, label)

      monitoredChatIds.add(peerId)
      monitoredChatLabels.set(peerId, label)
      resolvedGroups.push(label)
      console.log(`Live listener target: ${meta.groupName} (${peerId})`)
    } catch (err: any) {
      console.error(
        `Could not resolve TARGET_GROUPS entry "${groupIdentifier}":`,
        err.message
      )
    }
  }

  if (monitoredChatIds.size === 0) {
    console.warn("No valid Telegram groups resolved; live listener not started")
    return getLiveListenerStatus()
  }

  // Avoid passing resolved entity objects to NewMessage({ chats }).
  // GramJS stringifies chats before resolving them, so Api.Channel objects
  // become "[object Object]". We filter by normalized peer ID ourselves.
  eventBuilder = new NewMessage({
    incoming: INCLUDE_OWN_MESSAGES ? undefined : true,
  })

  handler = async (event: NewMessageEvent) => {
    lastEventAt = new Date().toISOString()

    try {
      const chatId = event.chatId?.toString()

      if (DEBUG_ALL_NEW_MESSAGE_EVENTS) {
        console.log(
          `NewMessage event chat=${chatId ?? "unknown"} out=${event.message.out ? "yes" : "no"} text=${previewText(
            event.message.message || event.message.text || ""
          )}`
        )
      }

      if (!chatId || !monitoredChatIds.has(chatId)) return

      if (LOG_INCOMING_MESSAGES) {
        const label = monitoredChatLabels.get(chatId) ?? chatId
        console.log(
          `Incoming message in ${label}: ${previewText(event.message.message || event.message.text || "")}`
        )
      }

      const sent = await processLeadMessage(client, event.message)
      if (!sent) return

      leadsSent++
      lastLeadAt = new Date().toISOString()
    } catch (err: any) {
      console.error("Live listener error:", err.message)
    }
  }

  client.addEventHandler(handler, eventBuilder)
  isListening = true

  console.log(
    `Live listener started for ${monitoredChatIds.size} group${monitoredChatIds.size === 1 ? "" : "s"}`
  )

  return getLiveListenerStatus()
}

export function getLiveListenerStatus(): LiveStatus {
  return {
    isListening,
    targetGroups: TARGET_GROUPS,
    resolvedGroups,
    leadsSent,
    lastLeadAt,
    lastEventAt,
  }
}

export async function stopLiveListener(): Promise<void> {
  if (!isListening || !handler || !eventBuilder) return

  const client: TelegramClient = await getClient()
  client.removeEventHandler(handler, eventBuilder)

  isListening = false
  handler = null
  eventBuilder = null
}

function previewText(text: string) {
  const oneLine = text.replace(/\s+/g, " ").trim()
  if (!oneLine) return "[non-text message]"
  return oneLine.length > 120 ? `${oneLine.slice(0, 120)}...` : oneLine
}

async function ensureJoined(
  client: TelegramClient,
  entity: Api.TypeChat | Api.TypeUser,
  label: string
) {
  if (!AUTO_JOIN_TARGET_GROUPS) return

  if (!(entity instanceof Api.Channel)) {
    console.log(`Join check skipped for ${label}: not a public channel/supergroup`)
    return
  }

  try {
    await client.invoke(
      new Api.channels.JoinChannel({
        channel: entity,
      })
    )
    console.log(`Joined/subscribed to ${label}`)
  } catch (err: any) {
    const message = String(err.message || err)

    if (
      message.includes("USER_ALREADY_PARTICIPANT") ||
      message.includes("already a participant")
    ) {
      console.log(`Already joined ${label}`)
      return
    }

    console.warn(`Could not auto-join ${label}: ${message}`)
  }
}

async function logMembership(
  client: TelegramClient,
  entity: Api.TypeChat | Api.TypeUser,
  label: string
) {
  if (!(entity instanceof Api.Channel)) {
    console.log(`Membership check skipped for ${label}: basic chat/user entity`)
    return
  }

  try {
    await client.invoke(
      new Api.channels.GetParticipant({
        channel: entity,
        participant: await client.getMe(true),
      })
    )
    console.log(`Membership verified for ${label}`)
  } catch (err: any) {
    console.warn(`Membership not verified for ${label}: ${String(err.message || err)}`)
  }
}
