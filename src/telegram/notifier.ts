const BOT_TOKEN = process.env.BOT_TOKEN || ""
const MY_CHAT_ID = process.env.MY_CHAT_ID || ""

export interface LeadPayload {
  groupName: string
  groupUsername: string | null
  groupId: string
  isPrivate: boolean
  senderName: string
  senderUsername: string | null
  senderId: string
  messageText: string
  messageId: number
  messageDate: Date
  matchScore?: number
  matchedSignals?: string[]
}

export async function sendLeadNotification(lead: LeadPayload): Promise<void> {
  if (!BOT_TOKEN || !MY_CHAT_ID) {
    console.error("BOT_TOKEN or MY_CHAT_ID missing in .env")
    return
  }

  const time = lead.messageDate.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })

  const preview =
    lead.messageText.length > 700
      ? `${lead.messageText.slice(0, 700)}...`
      : lead.messageText

  const senderLabel = lead.senderUsername
    ? `${lead.senderName} (@${lead.senderUsername})`
    : `${lead.senderName} (${lead.senderId})`

  const groupLabel = lead.groupUsername
    ? `${lead.groupName} (@${lead.groupUsername})`
    : `${lead.groupName} (${lead.isPrivate ? "private" : lead.groupId})`

  const text = [
    `<b>New Dev Lead</b>`,
    ``,
    `<b>Group:</b> ${escapeHtml(groupLabel)}`,
    `<b>From:</b> ${escapeHtml(senderLabel)}`,
    `<b>Time:</b> ${escapeHtml(time)} IST`,
    lead.matchScore !== undefined
      ? `<b>Match score:</b> ${lead.matchScore}`
      : null,
    ``,
    `<b>Message</b>`,
    escapeHtml(preview),
  ]
    .filter((line): line is string => line !== null)
    .join("\n")

  const inlineKeyboard = buildInlineKeyboard(lead)

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: MY_CHAT_ID,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup:
            inlineKeyboard.length > 0
              ? { inline_keyboard: inlineKeyboard }
              : undefined,
        }),
      }
    )

    const data = await res.json()
    if (!data.ok) {
      console.error("Telegram bot send error:", data.description)
      return
    }

    console.log(`Lead sent: ${lead.senderName} from ${groupLabel}`)
  } catch (err) {
    console.error("Failed to send notification:", err)
  }
}

export async function sendStatusMessage(text: string): Promise<void> {
  if (!BOT_TOKEN || !MY_CHAT_ID) return

  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: MY_CHAT_ID,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  })
}

function buildInlineKeyboard(lead: LeadPayload) {
  const keyboard: Array<Array<{ text: string; url: string }>> = []
  const groupRow: Array<{ text: string; url: string }> = []

  if (!lead.isPrivate && lead.groupUsername) {
    groupRow.push({
      text: "Open message",
      url: `https://t.me/${lead.groupUsername}/${lead.messageId}`,
    })
    groupRow.push({
      text: "Open group",
      url: `https://t.me/${lead.groupUsername}`,
    })
  }

  if (groupRow.length > 0) keyboard.push(groupRow)

  if (lead.senderUsername) {
    keyboard.push([
      {
        text: "View profile",
        url: `https://t.me/${lead.senderUsername}`,
      },
      {
        text: "Send DM",
        url: `https://t.me/${lead.senderUsername}`,
      },
    ])
  }

  return keyboard
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}
