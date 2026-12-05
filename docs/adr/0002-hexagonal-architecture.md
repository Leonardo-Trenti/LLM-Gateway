# ADR 0002 · Architettura esagonale (Clean Architecture)

- **Stato:** accettato
- **Data:** 2026-12-05

## Contesto

Il gateway dipende da molte tecnologie esterne: provider LLM diversi, Redis, Postgres, SQS. Le
regole di business (rate limit, budget, fallback, calcolo dei costi) devono essere testabili in
millisecondi, senza servizi esterni, e non devono cambiare se cambia una libreria.

## Decisione

Ogni modulo ha quattro cartelle con una sola regola di dipendenza: **le frecce puntano verso il
dominio**.

| Cartella          | Contenuto                                         | Può importare            |
| ----------------- | ------------------------------------------------- | ------------------------ |
| `domain/`         | entità, value object, errori: TypeScript puro     | solo `src/shared/kernel` |
| `application/`    | use case e porte (interfacce)                     | `domain`                 |
| `infrastructure/` | adapter: repository Drizzle, Redis, SQS, provider | tutto                    |
| `interface/http/` | controller, DTO, mapper degli errori              | tutto                    |

NestJS si usa solo nei livelli esterni e per collegare porte e adapter tramite dependency
injection. La regola è verificata in CI con `eslint-plugin-boundaries` (vedi `eslint.config.js`).

## Alternative considerate

- **Struttura a livelli tecnici** (`controllers/`, `services/`, `repositories/`): semplice, ma il
  dominio finisce per dipendere dall'ORM e dal framework.
- **Architettura esagonale senza controllo automatico**: la regola si erode alla prima scadenza.

## Conseguenze

- I test unitari usano adapter finti in memoria: veloci e deterministici.
- Più file e più indirezione rispetto a un approccio "tutto nel service".
- Sostituire una tecnologia (es. SQS con un'altra coda) significa scrivere un nuovo adapter.
