
import {
  sendTelegramMessage,
} from "../services/telegramService.js";

async function main() {
  await sendTelegramMessage(
    [
      "✅ TELEGRAM BOT CONNECTED",
      "",
      "Monitoring Listrik PM2120",
      "Backend berhasil terhubung dengan Telegram Bot API.",
    ].join("\n")
  );

  console.log(
    "[Telegram] Test message successfully sent."
  );
}

void main().catch((error: unknown) => {
  console.error(
    "[Telegram] Test failed:",
    error
  );

  process.exitCode = 1;
});
