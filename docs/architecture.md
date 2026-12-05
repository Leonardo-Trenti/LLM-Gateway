# Architettura

Questo documento descrive l'architettura del gateway. Le decisioni con le loro motivazioni sono
negli [ADR](adr/README.md).

## Il problema

Le aziende che integrano modelli linguistici incontrano sempre gli stessi problemi: costi fuori
controllo, chiavi API sparse in molti servizi, nessun piano B quando un provider ha un'interruzione,
nessuna visibilità sulle chiamate. Il gateway risolve questi problemi in un punto solo: tutte le
applicazioni chiamano il gateway invece del provider, e il gateway **autentica, limita, instrada,
misura e registra**.

## Vista d'insieme

```
                      ┌─────────────────────────────────────────────┐
 Applicazioni ──────► │ API (NestJS, senza stato, N istanze)        │ ──► Provider LLM
 (SDK OpenAI)         │ data plane /v1 · admin plane /admin/v1      │     (OpenAI-compat,
                      └───────┬──────────────┬──────────────┬───────┘      Anthropic, Ollama,
                              │              │              │              Mock)
                         ┌────▼────┐    ┌────▼─────┐   ┌────▼────┐
                         │  Redis  │    │ Postgres │   │   SQS   │
                         │ limiti, │    │ config,  │   │ eventi  │
                         │ cache   │    │ utilizzo │   │ di uso  │
                         └─────────┘    └────▲─────┘   └────┬────┘
                                             │              │
                                             │        ┌─────▼─────┐
                                             └────────┤  Worker   │ ──► DLQ
                                                      │ metering  │
                                                      └───────────┘
```

Il worker è l'unico che scrive l'utilizzo su Postgres; l'api scrive solo la configurazione
(admin plane) e pubblica gli eventi ([ADR 0001](adr/0001-modular-monolith.md)).

## Pipeline di una richiesta (data plane)

| #   | Passo       | Responsabilità                                                |
| --- | ----------- | ------------------------------------------------------------- |
| 1   | Auth        | HMAC della chiave → lookup (cache Redis, poi Postgres)        |
| 2   | Validazione | schema Zod della richiesta                                    |
| 3   | Rate limit  | token bucket RPM e TPM su Redis (script Lua atomico)          |
| 4   | Budget      | riserva del costo stimato (chiave e team)                     |
| 5   | Cache       | hash della richiesta normalizzata → Redis (solo se abilitata) |
| 6   | Router      | alias → deployment ordinati per priorità                      |
| 7   | Provider    | timeout + circuit breaker + retry + fallback al successivo    |
| 8   | Risposta    | JSON oppure SSE                                               |
| 9   | Evento      | `usage.recorded` → SQS (non blocca la risposta)               |
| 10  | Riconcilia  | budget: costo reale al posto di quello stimato                |

Gli errori di dominio (`InvalidApiKey`, `RateLimited`, `BudgetExceeded`,
`AllProvidersUnavailable`…) sono lanciati dai singoli passi e tradotti in HTTP in un unico
exception filter.

## Struttura del codice

```
src/
├── modules/<modulo>/
│   ├── domain/            # entità, value object, errori: TypeScript puro
│   ├── application/       # use case + porte (interfacce)
│   ├── infrastructure/    # adapter: Drizzle, Redis, SQS, provider
│   └── interface/http/    # controller, DTO, mapper degli errori
├── shared/                # config (Zod), logger, health, database, redis, coda
│   └── kernel/            # basi pure condivise dal dominio (es. DomainError)
├── main.api.ts            # entrypoint del gateway
└── main.worker.ts         # entrypoint del worker
```

La regola delle dipendenze ([ADR 0002](adr/0002-hexagonal-architecture.md)) è verificata da
ESLint: il dominio non importa nulla al di fuori di `shared/kernel`, l'application importa solo il
dominio.

## Moduli

| Modulo      | Responsabilità                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| `access`    | team, chiavi virtuali (HMAC + cache Redis), guard di autenticazione con scope                          |
| `providers` | porta `LlmProvider`, adapter Mock e OpenAI-compatibile (anche Ollama), segreti cifrati con AES-256-GCM |
| `routing`   | deployment con prezzi, alias con rotte per priorità, risoluzione alias → deployment                    |
| `inference` | use case "completa la chat": orchestra i passi della pipeline                                          |

I moduli comunicano tramite porte. Ad esempio `inference` definisce le proprie porte `Router` e
`ProviderResolver`, collegate ai servizi di `routing` e `providers` solo nel modulo NestJS.

## Errori

Gli errori di dominio hanno un `code` stabile. Un unico exception filter
(`src/shared/http/domain-exception.filter.ts`) lo traduce in HTTP con la tabella di
`error-catalog.ts`, in due formati: RFC 9457 su `/admin/*`, formato OpenAI altrove.

| Errore di dominio                         | HTTP |
| ----------------------------------------- | ---- |
| `invalid_api_key`                         | 401  |
| `insufficient_scope`, `alias_not_allowed` | 403  |
| `validation_error`                        | 400  |
| `not_found`, `model_not_found`            | 404  |
| `conflict`                                | 409  |
| `provider_error`                          | 502  |
| `all_providers_unavailable`               | 503  |
| `provider_timeout`                        | 504  |

## Configurazione

Tutta la configurazione arriva da variabili d'ambiente, validate con Zod all'avvio
(`src/shared/config/config.schema.ts`). Se una variabile manca o non è valida il processo non
parte ed elenca tutti i problemi in un unico messaggio (fail-fast). Vedi `.env.example`.

## Operazioni

| Endpoint            | Uso                                                                 |
| ------------------- | ------------------------------------------------------------------- |
| `GET /health/live`  | Il processo è vivo. Nessun controllo esterno.                       |
| `GET /health/ready` | Il processo può ricevere traffico: controlla Postgres, Redis e SQS. |

Ogni richiesta ha un `x-request-id` (riusato se il client lo invia, altrimenti generato), restituito
nella risposta e presente in ogni riga di log.

## Ambiente locale

`docker compose up -d` avvia Postgres (con pgvector), Redis ed ElasticMQ (compatibile con le API
SQS, così lo stesso adapter funziona in locale e su AWS). Ollama è opzionale con `--profile ollama`.
