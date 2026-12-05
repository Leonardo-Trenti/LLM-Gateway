# Changelog

Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/) e il progetto usa il
[Semantic Versioning](https://semver.org/lang/it/).

## [Unreleased]

### Aggiunto

- M1 · MVP: chiavi virtuali per team (HMAC-SHA-256 con pepper, cache Redis, revoca e rotazione),
  admin API per team, chiavi, provider, deployment e alias con audit log e specifica OpenAPI su
  `/admin/docs`, provider Mock e OpenAI-compatibile (anche Ollama) con chiavi cifrate AES-256-GCM,
  router alias → deployment, `POST /v1/chat/completions` e `GET /v1/models` compatibili con
  OpenAI, errori in formato RFC 9457 e OpenAI, script di seed, test di integrazione e end-to-end
  (incluso l'SDK ufficiale `openai`).

## [0.1.0] - 2026-12-05

### Aggiunto

- M0 · Fondamenta: tooling (TypeScript strict, ESLint con regole sui confini esagonali, Prettier,
  Husky, commitlint), scheletro NestJS/Fastify con processi api e worker, configurazione validata
  con Zod, logger pino con request id, `/health/live` e `/health/ready`, docker-compose con
  Postgres, Redis ed ElasticMQ, Dockerfile multi-stage non root, Vitest con SWC, CI su GitHub
  Actions, documentazione di architettura e ADR 0001-0003.
