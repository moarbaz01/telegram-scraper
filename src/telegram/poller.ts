import { Api } from "telegram"
import {
  POLLING_ENABLED,
  POLLING_INTERVAL_SECONDS,
  POLLING_DELAY_BETWEEN_GROUPS_MS,
  POLLING_MESSAGES_PER_GROUP,
  POLLING_SKIP_EXISTING_ON_FIRST_RUN,
  TARGET_GROUPS,
} from "../groups"
import { getClient } from "./client"
import { getGroupMeta, processLeadMessage } from "./scraper"
import { loadPollerState, savePollerState, type PollerState } from "../storage/state"

type PollerStatus = {
  isEnabled: boolean
  isRunning: boolean
  intervalSeconds: number
  messagesPerGroup: number
  delayBetweenGroupsMs: number
  targetGroups: string[]
  resolvedGroups: string[]
  lastPollAt: string | null
  lastPollLeadCount: number
  totalLeadsSent: number
  groupWatermarks: Record<string, number>
  skipExistingOnFirstRun: boolean
  lastError: string | null
}

let timer: ReturnType<typeof setInterval> | null = null
let isRunning = false
let resolvedGroups: string[] = []
let lastPollAt: string | null = null
let lastPollLeadCount = 0
let totalLeadsSent = 0
let lastError: string | null = null
let pollerState: PollerState | null = null
const entityCache = new Map<string, Api.TypeChat | Api.TypeUser>()

export async function startPollingFallback(): Promise<PollerStatus> {
  if (!POLLING_ENABLED) {
    console.log("Polling fallback disabled")
    return getPollingStatus()
  }

  if (timer) return getPollingStatus()

  await pollOnce()

  timer = setInterval(() => {
    pollOnce().catch((err) => {
      lastError = String(err.message || err)
      console.error("Polling fallback error:", lastError)
    })
  }, POLLING_INTERVAL_SECONDS * 1000)

  console.log(
    `Polling fallback started: every ${POLLING_INTERVAL_SECONDS}s, latest ${POLLING_MESSAGES_PER_GROUP} messages/group`
  )

  return getPollingStatus()
}

export async function pollOnce(): Promise<number> {
  if (isRunning) {
    console.log("Polling fallback already running, skipping tick")
    return 0
  }

  if (TARGET_GROUPS.length === 0) {
    console.warn("No TARGET_GROUPS set in src/groups.ts; polling skipped")
    return 0
  }

  isRunning = true
  lastPollAt = new Date().toISOString()
  lastPollLeadCount = 0

  try {
    const client = await getClient()
    const state = await getState()
    const labels: string[] = []

    for (const groupIdentifier of TARGET_GROUPS) {
      try {
        const entity = await getCachedEntity(groupIdentifier)
        const meta = getGroupMeta(entity)
        const label = meta.groupUsername ? `@${meta.groupUsername}` : meta.groupName
        const stateKey = getStateKey(meta.groupId, groupIdentifier)
        const previousWatermark = state.groupWatermarks[stateKey] ?? 0
        let nextWatermark = previousWatermark
        labels.push(label)

        const messages = await client.getMessages(entity, {
          limit: POLLING_MESSAGES_PER_GROUP,
        })

        let groupLeads = 0
        const sortedMessages = [...messages].sort((a, b) => a.id - b.id)

        if (previousWatermark === 0 && POLLING_SKIP_EXISTING_ON_FIRST_RUN) {
          const latestMessageId = sortedMessages.at(-1)?.id ?? 0
          if (latestMessageId > 0) {
            state.groupWatermarks[stateKey] = latestMessageId
            await savePollerState(state)
            console.log(`Polling fallback seeded ${label} at message ${latestMessageId}`)
          }
          continue
        }

        for (const msg of sortedMessages) {
          nextWatermark = Math.max(nextWatermark, msg.id)
          if (msg.id <= previousWatermark) continue

          const sent = await processLeadMessage(
            client,
            msg as Api.Message,
            entity
          )
          if (!sent) continue

          groupLeads++
          lastPollLeadCount++
          totalLeadsSent++
        }

        if (groupLeads > 0) {
          console.log(`Polling fallback: ${groupLeads} lead(s) from ${label}`)
        }

        if (nextWatermark > previousWatermark) {
          state.groupWatermarks[stateKey] = nextWatermark
          await savePollerState(state)
        }
      } catch (err: any) {
        lastError = `Polling ${groupIdentifier}: ${String(err.message || err)}`
        console.error(lastError)
      }

      await sleep(POLLING_DELAY_BETWEEN_GROUPS_MS)
    }

    resolvedGroups = labels
    console.log(
      `Polling fallback checked ${TARGET_GROUPS.length} group(s), leads=${lastPollLeadCount}`
    )

    return lastPollLeadCount
  } finally {
    isRunning = false
  }
}

export function getPollingStatus(): PollerStatus {
  return {
    isEnabled: POLLING_ENABLED,
    isRunning,
    intervalSeconds: POLLING_INTERVAL_SECONDS,
    messagesPerGroup: POLLING_MESSAGES_PER_GROUP,
    delayBetweenGroupsMs: POLLING_DELAY_BETWEEN_GROUPS_MS,
    targetGroups: TARGET_GROUPS,
    resolvedGroups,
    lastPollAt,
    lastPollLeadCount,
    totalLeadsSent,
    groupWatermarks: pollerState?.groupWatermarks ?? {},
    skipExistingOnFirstRun: POLLING_SKIP_EXISTING_ON_FIRST_RUN,
    lastError,
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function stopPollingFallback() {
  if (!timer) return

  clearInterval(timer)
  timer = null
}

async function getCachedEntity(groupIdentifier: string) {
  const cached = entityCache.get(groupIdentifier)
  if (cached) return cached

  const client = await getClient()
  const entity = (await client.getEntity(groupIdentifier)) as
    | Api.TypeChat
    | Api.TypeUser
  entityCache.set(groupIdentifier, entity)
  return entity
}

async function getState() {
  if (!pollerState) {
    pollerState = await loadPollerState()
  }

  return pollerState
}

function getStateKey(groupId: string, groupIdentifier: string) {
  return groupId !== "0" ? groupId : groupIdentifier
}
