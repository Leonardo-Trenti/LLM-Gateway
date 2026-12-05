# Changelog

Il formato segue [Keep a Changelog](https://keepachangelog.com/it-IT/1.1.0/) e il progetto usa il
[Semantic Versioning](https://semver.org/lang/it/).

## [Unreleased]

### Aggiunto

- M0 · Fondamenta: tooling (TypeScript strict, ESLint con regole sui confini esagonali, Prettier,
  Husky, commitlint), scheletro NestJS/Fastify con processi api e worker, configurazione validata
  con Zod, logger pino con request id, `/health/live` e `/health/ready`, docker-compose con
  Postgres, Redis ed ElasticMQ, Dockerfile multi-stage non root, Vitest con SWC, CI su GitHub
  Actions, documentazione di architettura e ADR 0001-0003.
