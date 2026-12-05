# ADR 0001 · Monolite modulare con due processi (api e worker)

- **Stato:** accettato
- **Data:** 2026-12-05

## Contesto

Il gateway ha due carichi di lavoro diversi: il percorso sincrono delle richieste (latenza bassa,
scalabilità orizzontale) e il metering asincrono (consumo di una coda, scritture su Postgres).
Il progetto è sviluppato da una sola persona.

## Decisione

Un unico codice sorgente, organizzato in moduli con confini netti (`src/modules/*`), da cui si
avviano due processi:

- `main.api.ts`: il gateway HTTP (data plane e admin plane), senza stato;
- `main.worker.ts`: il consumer degli eventi di utilizzo e i job periodici.

Entrambi sono costruiti dalla stessa immagine Docker; cambia solo il comando di avvio.

## Alternative considerate

- **Microservizi** (auth, routing, metering separati): deploy, rete, osservabilità e versionamento
  delle API interne moltiplicano il costo operativo senza un beneficio reale per un team di una
  persona.
- **Un solo processo** con il consumer dentro l'api: il lavoro lento del metering competerebbe con
  il percorso critico e i due carichi non si potrebbero scalare in modo indipendente.

## Conseguenze

- Un solo repository, una sola pipeline, un solo artefatto.
- api e worker scalano in modo indipendente (istanze api dietro il load balancer, worker in base
  alla profondità della coda).
- I moduli comunicano tramite porte: se un giorno servirà estrarne uno, il confine esiste già.
