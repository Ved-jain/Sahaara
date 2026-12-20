# Test Telegram delivery locally

1. Open the verified [@BotFather](https://t.me/BotFather) chat in Telegram and use `/newbot` to create a dedicated test bot. Use a chat belonging to a recipient who has agreed to the test. [Telegram bot setup](https://core.telegram.org/bots/tutorial)
2. Start a Bash terminal at the repo root. Enter the bot token at the hidden prompt. Enter the bot username without the leading `@`. Use a dedicated terminal because the variables stay in its environment until you unset them or close it.

   ```bash
   read -rsp 'Telegram bot token: ' TELEGRAM_BOT_TOKEN; printf '\n'
   read -rp 'Telegram bot username: ' TELEGRAM_BOT_USERNAME
   export TELEGRAM_BOT_TOKEN TELEGRAM_BOT_USERNAME
   npm run dev:api
   ```

3. Start `npm run dev:web` in a second terminal. Use the default localhost API. Open two independent browser profiles, pair the family device to the adult device, and approve status plus departure-alert sharing on the adult side.
4. In the family dashboard, choose **Link Telegram**, open the private-chat link, and tap **Start**. Wait for the dashboard to show the binding or refresh it. The local adapter uses polling, so use a bot with no existing webhook or competing poller. [Telegram Bot API](https://core.telegram.org/bots/api)
5. Start a live shared walk with the approved link. Use a consenting adult’s foreground GPS fixes. The browser’s location override is also suitable for a controlled local test when the recipient agrees to receive a real message. Use three usable fixes across at least 20 seconds outside the selected zone, then stay clearly outside for 30 additional seconds with fresh updates. The product’s labelled walk simulator never sends Telegram messages.
6. Confirm one receipt in the chat and **Telegram sent** in the dashboard. Continued outside fixes should leave that count at one. If the dashboard says **failed** or **unconfirmed**, record the result. An unconfirmed delivery is not retried automatically. End the walk, revoke access if the link was created just for the test, and unlink Telegram.

Keep tokens in the API process environment. Do not put them in Vite variables, Git, screenshots, or chat. Live Telegram delivery has not been verified without a configured test bot and consenting recipient.

## Future hosted configuration

The prepared SAM template accepts a stable `FamilyStateSecret` (64 hexadecimal characters generated from 32 random bytes) and optional `TelegramBotToken`, `TelegramBotUsername`, and `TelegramWebhookSecret`. Supply the values through a protected deployment channel. CloudFormation masks `NoEcho` values, but Lambda environment access still requires restricted IAM. The hosted adapter uses the dedicated bot’s HTTPS webhook at `/v1/telegram/webhook`, with Telegram’s `secret_token` matching `TelegramWebhookSecret`. Configure the webhook only after a hosted deployment is authorized. Use a separate bot for local polling and hosted webhook testing.
