# Stile condizionale nei modelli di stampa

## Intento
Un blocco (es. `{tavolo}`) deve poter uscire con uno stile diverso per asporto o per tavolo, così il biglietto si riconosce a colpo d'occhio. Senza duplicare il blocco.

## Cosa si vede
Nel pannello del blocco, sotto la formattazione: **Stile diverso per** `Nessuno | Tavoli | Asporto`.
Scegliendo Tavoli o Asporto compaiono Font, Larghezza, Altezza, Grassetto, Sottolineato, Inverso, inizializzati con lo stile attuale del blocco.
Nella lista blocchi un'etichetta segnala che il blocco ha uno stile condizionale. L'anteprima (esempio Tavolo/Asporto) mostra il risultato.

## Regole
- Nel caso scelto, lo stile condizionale sostituisce lo stile dei caratteri del blocco. Allineamento e righe vuote restano quelli del blocco.
- Vale per tutti i blocchi con formattazione (testo, riga, separatore, articoli, totali), in comanda e conto. Nei totali la riga TOTALE mantiene larghezza, altezza e grassetto propri.
- Se il blocco è visibile solo per Tavoli o solo per Asporto, la sezione non compare.
- Modelli esistenti: invariati. Nessuna migrazione DB (`blocks` è jsonb).

## Approcci
- **A. Stile condizionale sul blocco (scelto):** un blocco solo, modifica piccola.
- **B. Regole generiche se/allora:** più flessibile, molto più lavoro, nessun bisogno oggi.
- **C. Due blocchi con visibilità diversa:** zero codice, ma doppioni da tenere allineati.

## Obiettivi esclusi
Altre condizioni (coperti, destinazione, ecc.), più condizioni sullo stesso blocco.

## Come (deciso in autonomia)
- `template.ts`: campo opzionale `conditionalStyle` sul blocco, conservato da `normalizeBlock`.
- `layout.ts`: stile effettivo risolto una volta in `layoutTicket`; encoder ESC/POS e anteprima non cambiano.
- Test su `layoutTicket` (tavolo/asporto) e sulla normalizzazione; verifica anteprima su :3001.
