import "server-only"

/**
 * Notifications sur téléphone par Telegram : l'utilisateur crée lui-même un bot (@BotFather)
 * et renseigne TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID dans les variables d'environnement.
 */
export const telegramReady = () => !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID

export async function sendTelegram(text: string): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID
  if (!token || !chat) return { sent: false, reason: "Telegram non configuré (TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID)" }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return { sent: false, reason: `Telegram : HTTP ${res.status}` }
    return { sent: true }
  } catch (e) {
    return { sent: false, reason: `Telegram : ${(e as Error).message}` }
  }
}
