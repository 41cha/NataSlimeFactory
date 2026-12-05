import { buildHttpServer } from './api/server.js';
import { createTelegramBot } from './bot/index.js';
import { config } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/connection.js';
import { seedIfEmpty } from './db/seed.js';
import { notificationService } from './services/notificationService.js';
import { logger } from './utils/logger.js';

async function main() {
  await connectDatabase(config.MONGODB_URI);
  await seedIfEmpty();

  let bot = undefined;
  if (config.TELEGRAM_BOT_TOKEN) {
    bot = createTelegramBot(config.TELEGRAM_BOT_TOKEN);
    notificationService.setBot(bot);
  } else {
    logger.warn('TELEGRAM_BOT_TOKEN is empty; running HTTP API / Admin Panel without Telegram Bot');
  }

  const app = await buildHttpServer(bot);

  await app.listen({ port: config.PORT, host: '0.0.0.0' });
  logger.info({ port: config.PORT, mode: config.NODE_ENV }, 'HTTP server listening');

  if (bot) {
    if (config.TELEGRAM_BOT_MODE === 'webhook') {
      const baseUrl = config.PUBLIC_BASE_URL.replace(/\/$/, '');
      const webhookUrl = `${baseUrl}/api/telegram/webhook`;
      await bot.api.setWebhook(webhookUrl, {
        secret_token: config.TELEGRAM_WEBHOOK_SECRET,
      });
      logger.info({ webhookUrl }, 'Telegram webhook configured');
    } else {
      await bot.api.deleteWebhook({ drop_pending_updates: false });
      bot.start({
        onStart: (botInfo) => {
          logger.info({ username: botInfo.username }, 'Telegram bot started in polling mode');
        },
      });
    }
  }

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down gracefully...');
    if (bot && config.TELEGRAM_BOT_MODE === 'polling') {
      await bot.stop();
    }
    await app.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error(err, 'Fatal startup error');
  process.exit(1);
});
