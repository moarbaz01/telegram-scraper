import { Elysia, t } from "elysia"
import { TARGET_GROUPS } from "./groups"
import {
  getIsManualScrapeRunning,
  scrapeSingleGroup,
  triggerManualScrape,
} from "./telegram/scraper"
import { sendStatusMessage } from "./telegram/notifier"
import { getLiveListenerStatus, startLiveListener } from "./telegram/liveListener"
import { getPollingStatus, startPollingFallback } from "./telegram/poller"

const PORT = parseInt(process.env.PORT || "3000")

async function bootstrap() {
  console.log("Starting TG Lead Scraper in hybrid listener + polling mode...")

  const liveStatus = await startLiveListener()
  const pollingStatus = await startPollingFallback()

  await sendStatusMessage(
    `<b>TG Lead Scraper is live!</b>\n\nMode: <code>listener + ${Math.round(
      pollingStatus.intervalSeconds / 60
    )}m polling</code>\nMonitoring groups:\n${TARGET_GROUPS.map(
      (g) => `- ${g}`
    ).join("\n")}\n\nResolved: <code>${liveStatus.resolvedGroups.length}</code>`
  )
}

const app = new Elysia()
  .get("/", () => ({
    status: "ok",
    service: "tg-lead-scraper",
    mode: "listener-plus-polling",
    uptime: process.uptime(),
    listener: getLiveListenerStatus(),
    polling: getPollingStatus(),
    isManualScrapeRunning: getIsManualScrapeRunning(),
  }))

  // Manually backfill recent messages from all groups.
  .post("/scrape", async () => {
    if (getIsManualScrapeRunning()) {
      return { success: false, message: "Manual scrape already in progress" }
    }

    triggerManualScrape().catch(console.error)
    return {
      success: true,
      message: "Manual backfill triggered. Listener and polling keep running.",
    }
  })

  // Manually backfill one group on demand.
  .post(
    "/scrape/:group",
    async ({ params }) => {
      const { group } = params
      try {
        const leads = await scrapeSingleGroup(group)
        return {
          success: true,
          group,
          leadsFound: leads,
          message: `${leads} leads sent to your bot`,
        }
      } catch (err: any) {
        return { success: false, error: err.message }
      }
    },
    {
      params: t.Object({ group: t.String() }),
    }
  )

  .get("/status", () => ({
    mode: "listener-plus-polling",
    listener: getLiveListenerStatus(),
    polling: getPollingStatus(),
    isManualScrapeRunning: getIsManualScrapeRunning(),
    uptime: `${Math.floor(process.uptime() / 60)} minutes`,
  }))

  .listen(PORT)

console.log(`Elysia server running on http://localhost:${PORT}`)

bootstrap().catch((err) => {
  console.error("Fatal bootstrap error:", err)
  process.exit(1)
})

export type App = typeof app
