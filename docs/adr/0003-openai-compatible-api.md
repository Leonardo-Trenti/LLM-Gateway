# ADR 0003 · API compatibile con il formato OpenAI

- **Stato:** accettato
- **Data:** 2026-12-05

## Contesto

Le applicazioni che useranno il gateway sono già scritte con SDK esistenti. Un'API proprietaria
costringerebbe ogni team a riscrivere il codice di integrazione.

## Decisione

Il data plane espone `POST /v1/chat/completions` e `GET /v1/models` nel formato di OpenAI, anche
in streaming SSE e anche per gli errori (`{ "error": { message, type, code, param } }`). Il campo
`model` contiene un **alias** del gateway (es. `smart`), non il nome di un modello reale.

Gli adapter dei provider traducono da e verso il formato di ciascun provider (Anthropic, Ollama…).

## Alternative considerate

- **API proprietaria**: più libertà, ma nessun SDK esistente funzionerebbe.
- **Formato Anthropic Messages**: altrettanto valido, ma meno diffuso come standard di fatto tra
  i provider compatibili.

## Conseguenze

- Qualsiasi SDK compatibile funziona cambiando solo l'URL base. Lo dimostra un test e2e con il
  client ufficiale `openai` (M5).
- Le estensioni del gateway passano da header (`x-gateway-cache`, `x-gateway-provider`) e non dal
  corpo, per non rompere la compatibilità.
- L'admin plane non ha questo vincolo e usa RFC 9457 per gli errori.
