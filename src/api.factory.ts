import type { IncomingMessage } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { ApiModule } from './api.module.js';
import { AccessModule } from './modules/access/access.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { RoutingModule } from './modules/routing/routing.module.js';
import type { AppConfig } from './shared/config/index.js';
import { REQUEST_ID_HEADER, resolveRequestId } from './shared/logger/index.js';
import { setupOpenApi } from './shared/openapi/setup-openapi.js';

/** Costruisce l'app api: usata dall'entrypoint e dai test end-to-end. */
export async function createApiApp(config: AppConfig): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    bodyLimit: config.BODY_LIMIT_BYTES,
    genReqId: (req: IncomingMessage) => resolveRequestId(req),
    trustProxy: true,
  });
  const fastify = adapter.getInstance();
  // Un POST senza body (es. /keys/:id/revoke) con content-type JSON non è un errore.
  fastify.removeContentTypeParser('application/json');
  fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (text.trim() === '') return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch {
      done(
        Object.assign(new Error('Il body non è un JSON valido'), { statusCode: 400 }),
        undefined,
      );
    }
  });
  // L'id della richiesta torna sempre al client, uguale a quello nei log.
  fastify.addHook('onRequest', async (request, reply) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
  });

  const app = await NestFactory.create<NestFastifyApplication>(ApiModule.forRoot(config), adapter, {
    bufferLogs: true,
    // Il parser JSON è registrato sopra: tollera i body vuoti.
    bodyParser: false,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  setupOpenApi(app, [AccessModule, ProvidersModule, RoutingModule]);
  return app;
}
