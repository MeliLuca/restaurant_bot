# Comande compatte (pizzeria, insalatona, raggruppamento)

## Intento
Con 15-20 pizze/bruschette per tavolo la comanda diventa lunghissima (un ingrediente per riga, ~7 righe a pizza) e difficile da leggere. Il pizzaiolo guarda la comanda tutta insieme per organizzarsi (quante basi stendere, cosa fare insieme). Obiettivo: carta più corta e lettura a colpo d'occhio, senza perdere gli ingredienti da mettere.

## Regole per tutte le comande (cucina, pizzeria, bar)
- **Raggruppamento:** righe con stesso prodotto, stesse variazioni e stessa nota → una riga, quantità sommata.
- **Ordine:** in ogni sezione prima i piatti senza variazioni né note, poi quelli con variazioni o note.
- Sezione "altri piatti" in fondo alla comanda cucina: raggruppata anche lei (solo nomi, come oggi).
- Conto e pre-conto: invariati.

## Pizze, bruschette e Insalatona base
- Titolo di sezione `PIZZE` / `BRUSCHETTE` / `INSALATE` una volta sola, al posto dell'etichetta su ogni piatto.
- Testa e ingredienti sulla stessa riga, separati da virgola; se non ci stanno vanno a capo sotto, allineati dopo la testa.
- Pizze/bruschette: testa `BASE` / `* BIANCA *` / `* ROSSA *` come oggi (regole di `pizzaLine` invariate).
- Insalatona base: testa `INSALATA`, poi **tutti** gli ingredienti finali (misticanza compresa), variazioni già incluse. Solo "Insalatona base", non "Insalata di pollo" né altri piatti freddi.
- Raggruppamento per risultato: stessi ingredienti finali + stesse righe `NO` + stessa nota → una riga, anche se uno ci arriva per variazione.
- Ordine: prima i non variati, poi i variati; dentro ciascuna parte BASE → BIANCA → ROSSA → altre teste.
- Note e righe `* NO … *` sotto il piatto, tra asterischi. `NO` esce solo per un ingrediente tolto che non è nella ricetta (caso raro: l'utente conferma che non esistono ingredienti messi per abitudine fuori ricetta).
- Nessuna riga vuota tra un piatto e l'altro.

```
PIZZE
3x BASE   salsiccia, friarielli
2x BIANCA patate, rosmarino
1x BASE   speck, noci, gorgonzola, salsiccia
          * BEN COTTA *
INSALATE
2x INSALATA carote, mais, misticanza, pomodoro,
            radicchio, tonno
---------------------------
2  TAGLIATA
1  TAGLIATA
   * NO RUCOLA *
```

## Approcci
- **A. Formato fisso nel codice (scelto dall'utente):** come BASE/BIANCA/ROSSA oggi; veloce, coerente.
- **B. Opzioni nei modelli di stampa:** configurabile, più lavoro; aggiungibile sopra A in futuro.

## Obiettivi esclusi
Schermo `/kitchen` (resta formato attuale), opzioni configurabili, conto/pre-conto.

## Vincoli
- Articoli comanda oggi ad altezza doppia, 48 colonne: testa + ingredienti in un solo stile per riga.
- `layout.ts`, `template.ts`, `route-order.ts` hanno modifiche non salvate di un'altra sessione (stile condizionale): non toccarle né includerle nei commit.
- Test e verifica solo su dev (:3001, stampante finta), mai su :3000.

## Scelte lasciate al costruttore (decise in autonomia)
- Insalatona riconosciuta per nome del piatto (`insalatona base`, senza maiuscole) — fisso nel codice come richiesto.
- Ordine ingredienti insalata: quello della ricetta, aggiunte in fondo.
- Logica in `route-order.ts` (raggruppamento, ordine, sezioni, riga insalata), resa in `layout.ts`; un test per regola.
- Frazioni da conto diviso (`1/N`) restano distinte nel raggruppamento.
