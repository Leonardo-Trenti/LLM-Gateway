import 'reflect-metadata';
import type { IncomingMessage } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { ApiModule } from './api.module.js';
import { AccessModule } from './modules/access/access.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { RoutingModule } from './modules/routing/routing.module.js';
import { loadConfigOrExit } from './bootstrap.js';
import { setupOpenApi } from './shared/openapi/setup-openapi.js';
import { REQUEST_ID_HEADER, resolveRequestId } from './shared/logger/index.js';

async function main(): Promise<void> {
  const config = loadConfigOrExit();

  const adapter = new FastifyAdapter({
    bodyLimit: config.BODY_LIMIT_BYTES,
    genReqId: (req: IncomingMessage) => resolveRequestId(req),
    trustProxy: true,
  });
  // L'id della richiesta torna sempre al client, uguale a quello nei log.
  adapter.getInstance().addHook('onRequest', async (request, reply) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
  });

  const app = await NestFactory.create<NestFastifyApplication>(ApiModule.forRoot(config), adapter, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  setupOpenApi(app, [AccessModule, ProvidersModule, RoutingModule]);

  await app.listen(config.PORT, config.HOST);
  app.get(Logger).log(`Gateway in ascolto su http://${config.HOST}:${config.PORT}`, 'Bootstrap');
}

void main();
