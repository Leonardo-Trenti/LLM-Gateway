# ADR 0004 · Importi come interi in micro-dollari (bigint)

- **Stato:** accettato
- **Data:** 2026-12-05

## Contesto

Il gateway calcola costi, budget e report. I prezzi dei modelli sono spesso frazioni di
centesimo per token (es. 0,15 $ per milione di token).

## Decisione

Tutti gli importi sono **interi in micro-dollari** (1 $ = 1.000.000 µ$): `bigint` in TypeScript,
`bigint` in PostgreSQL. I prezzi dei deployment sono in micro-dollari per milione di token.
Il costo di una richiesta è `ceil((in × prezzo_in + out × prezzo_out) / 1.000.000)`: si arrotonda
per eccesso, così il gateway non regala mai frazioni di costo.

Nelle API JSON gli importi sono numeri interi (validati entro `Number.MAX_SAFE_INTEGER`, cioè
oltre 9 miliardi di dollari).

## Alternative considerate

- **Float**: `0.1 + 0.2 !== 0.3`; gli errori si accumulano sulle somme.
- **`numeric` di PostgreSQL con una libreria decimale**: corretto ma più lento e più verboso;
  la precisione al micro-dollaro è più che sufficiente.

## Conseguenze

- Somme e confronti esatti, anche nei contatori di Redis (interi).
- Le conversioni da/verso dollari avvengono solo ai bordi (report, interfacce).
