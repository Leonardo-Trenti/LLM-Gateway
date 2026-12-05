# LLM Gateway

Un punto di accesso unico, sicuro e misurabile ai modelli linguistici: autentica, limita,
instrada, misura e registra ogni chiamata ai provider LLM.

[![CI](https://github.com/Leonardo-Trenti/LLM-Gateway/actions/workflows/ci.yml/badge.svg)](https://github.com/Leonardo-Trenti/LLM-Gateway/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Stato: in sviluppo, milestone **M0 · Fondamenta**. Vedi il [CHANGELOG](CHANGELOG.md).

## Perché esiste

Le aziende che integrano LLM nei propri prodotti hanno costi fuori controllo, chiavi API sparse
nel codice, nessun piano B quando un provider cade e nessuna visibilità sulle chiamate. Il gateway
risolve questi problemi in un punto solo: le applicazioni chiamano il gateway, con un'API
compatibile con OpenAI, invece del provider.

## Funzionalità (obiettivo)

- API compatibile con OpenAI (`POST /v1/chat/completions`), anche in streaming SSE
- Chiavi virtuali per team con scope, scadenza, revoca e rotazione
- Rate limiting RPM/TPM e budget mensili per chiave e per team
- Routing con alias e fallback automatico tra provider (timeout, retry, circuit breaker)
- Cache delle risposte e metering asincrono tramite coda
- Log strutturati, tracing OpenTelemetry, metriche Prometheus

## Architettura

Monolite modulare con due processi (api e worker), architettura esagonale. Dettagli in
[docs/architecture.md](docs/architecture.md) e negli [ADR](docs/adr/README.md).

## Avvio rapido

Prerequisiti: Node.js 22, pnpm 10, Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d      # Postgres (pgvector), Redis, ElasticMQ
pnpm dev:api              # gateway su http://localhost:3000
curl localhost:3000/health/ready
```

## Test

```bash
pnpm test        # test unitari
pnpm test:cov    # con copertura (soglia 80% su domain e application)
pnpm lint && pnpm typecheck
```

## Licenza

[MIT](LICENSE)
