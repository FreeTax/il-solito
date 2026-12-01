# Fase 2: decisioni di design

## Serie e statistiche (risposte del 30/11/2026, Q24–Q28)
- Un giorno conta per la serie appena il turno del giorno viene **iniziato**.
- Giorno saltato: **«caffè sospeso»**, un `freeze` generico nel motore (il nome lo dà il tema): se ne guadagna uno ogni 7 giorni di serie, massimo 2 da parte.
- Dove si vede: serie sul pulsante del menu e sullo scontrino, più una nuova scena «Il tuo bancone» con record e calendario.
- Storico: **tutti i giorni in formato compatto** (circa 25 KB l'anno), chiave `<ns>:history` con numero di versione.
- Premi: **solo prestigio**, cioè traguardi a 7, 30 e 100 giorni e la serie nel testo condiviso. Nessun bonus sulle mance.
- Logica in `src/engine/core/streak.ts` come funzioni pure sulle date, salvataggio sotto il namespace del tema, testi forniti dal tema.

## Clienti abituali (Q14–Q18)
- Memoria: il solito va ricordato **solo dentro il turno** (così il turno del giorno resta equo).
- Ritmo: **due abituali intrecciati** per turno: prima visita con l'ordine esplicito, poi tornano chiedendo «il solito!».
- Aiuto: **sbirciata a pagamento**: toccando il fumetto si vede la ricetta, ma si perde metà mancia e non conta tra i «soliti ricordati».
- Origine: **personaggi scritti nel tema** con il loro solito fisso.
- Premio: mancia ×1,5 se ricordato, più la riga «Soliti ricordati N/M» sullo scontrino e 🔁 nel testo condiviso.

## Bevande da sbloccare (Q19–Q23, Q29)
- Q29: le bevande del menu M8 (ristretto, lungo, marocchino, americano, cornetti) sono **subito disponibili**; si sbloccano solo quelle rinviate alla fase 2 (shakerato, latte macchiato, corretto, spremuta, orzo).
- Regola: una bevanda si sblocca a **soglie sulle mance guadagnate in totale** (non si spendono).
- Ritmo: **veloce all'inizio, poi più lento**.
- Dove: lavagna «Il listino» nel menu con le bevande sbloccate e quelle ancora chiuse, più un avviso sullo scontrino quando se ne sblocca una.
- Dati: una lista `progression` nel tema; sul telefono si salvano solo i contatori (mance totali).
- Mance: più alte per le bevande più difficili, usando il campo `difficulty` che le ricette hanno già.
- Vincolo: il turno del giorno resta uguale per tutti, quindi le bevande sbloccate valgono solo nel turno libero.
