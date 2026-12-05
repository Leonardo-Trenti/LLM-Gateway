# ADR 0007 · Chiavi virtuali salvate come HMAC-SHA-256 con pepper

- **Stato:** accettato
- **Data:** 2026-12-05

## Contesto

Ogni richiesta del data plane porta una chiave virtuale (`gw_live_...`) da verificare. Il database
non deve contenere chiavi utilizzabili: se venisse esfiltrato, le chiavi non devono essere
recuperabili.

## Decisione

- Una chiave sono 32 byte casuali (`crypto.randomBytes`) in base64url, con prefisso `gw_live_`.
- Si salva solo `HMAC-SHA-256(pepper, chiave)`. Il pepper è un segreto del server
  (`API_KEY_PEPPER`), mai nel database.
- La ricerca avviene per hash (indice `UNIQUE` su `key_hash`), con una cache in Redis di 60 s
  invalidata esplicitamente alla revoca.
- Si salva anche un prefisso visibile (`gw_live_a1b2`) per riconoscere la chiave nell'admin.
- La chiave in chiaro è restituita una sola volta, alla creazione.

## Alternative considerate

- **bcrypt / argon2**: sono lenti apposta per proteggere password deboli. Una chiave da 256 bit
  non è indovinabile, quindi la lentezza non aggiunge sicurezza ma aggiunge decine di millisecondi
  a ogni richiesta, e impedisce la ricerca per hash.
- **SHA-256 senza pepper**: con il solo database un attaccante potrebbe verificare chiavi trapelate
  altrove; il pepper lega la verifica a un segreto che non sta nel database.

## Conseguenze

- Verifica in microsecondi, nessun costo di latenza.
- Ruotare il pepper invalida tutte le chiavi: è un'operazione da pianificare.
- Il messaggio d'errore è identico per chiave assente, sconosciuta, revocata o scaduta: non si
  rivela se una chiave esiste.
