import fs from 'node:fs';
import path from 'node:path';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { webhookCallback, type Bot } from 'grammy';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerWebhookRoutes } from './routes/webhooks.js';

export async function buildHttpServer(bot?: Bot): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  await app.register(cors, { origin: true });

  app.get('/health', async () => ({
    status: 'ok',
    dbConnected: mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString(),
  }));

  await registerWebhookRoutes(app);
  await registerAdminRoutes(app);

  if (bot && config.TELEGRAM_BOT_MODE === 'webhook') {
    app.post(
      '/api/telegram/webhook',
      webhookCallback(bot, 'fastify', {
        secretToken: config.TELEGRAM_WEBHOOK_SECRET,
      })
    );
  }

  // Serve built React Admin Panel in production / when admin/dist exists
  const adminDistPath = path.resolve(process.cwd(), 'admin', 'dist');
  if (fs.existsSync(adminDistPath)) {
    await app.register(fastifyStatic, {
      root: adminDistPath,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler(async (request, reply) => {
      if (request.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'API route not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  return app;
}
