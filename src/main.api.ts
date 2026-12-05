import 'reflect-metadata';
import { Logger } from 'nestjs-pino';
import { createApiApp } from './api.factory.js';
import { loadConfigOrExit } from './bootstrap.js';

async function main(): Promise<void> {
  const config = loadConfigOrExit();
  const app = await createApiApp(config);
  await app.listen(config.PORT, config.HOST);
  app.get(Logger).log(`Gateway in ascolto su http://${config.HOST}:${config.PORT}`, 'Bootstrap');
}

void main();
