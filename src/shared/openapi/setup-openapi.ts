import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Specifica OpenAPI dell'admin plane, generata dal codice e servita su /admin/docs. */
export function setupOpenApi(
  app: INestApplication,
  include: (new (...args: never[]) => unknown)[],
) {
  const config = new DocumentBuilder()
    .setTitle('LLM Gateway · Admin API')
    .setDescription(
      'Gestione di team, chiavi virtuali, provider, deployment e alias. ' +
        'Richiede una chiave con scope "admin". Errori in formato RFC 9457 (application/problem+json).',
    )
    .setVersion('1')
    .addBearerAuth({ type: 'http', scheme: 'bearer', description: 'Chiave virtuale gw_live_...' })
    .build();
  const document = SwaggerModule.createDocument(app, config, { include });
  SwaggerModule.setup('admin/docs', app, document, { jsonDocumentUrl: 'admin/docs/openapi.json' });
}
