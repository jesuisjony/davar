# French BYM reader

Select French to read BYM in the main reader. The reader uses the displayed chapter and verse numbers to look up BYM text. Those numbers can differ between editions. A missing reference gets a French notice. To browse the complete edition with its own navigation, open the book picker and select **Lire l’édition BYM complète** beside the language controls. Choose a book and chapter to read the French edition. The reader uses BYM’s own numbering, independently of the Hebrew and Greek overlays. The attribution links to [Bible de Yéhoshoua ha Mashiah, ANJC Production](https://bym.bible). Keep Davar free and retain that credit on both clients.

## Rebuild

Run `python3 scripts/import_bym.py /path/to/external-cache` from the repository root with a fresh cache for a new edition. The importer fetches the publisher’s public chapter index and individual HTML chapters with a delay between requests. Repeat with the same directory to resume an interrupted download. Only normalized JSON in `data/bym` belongs in Git. Do not add the cache or any app binaries.

The importer retains the publisher's verse identifiers and text, omitting cross-reference markers, notes and headings. It checks book identifiers, chapter order and coverage. Review differences against the [publisher’s reader](https://www.bibledeyehoshouahamashiah.org/lire.html) before release. The web build copies the normalized books into the distribution at `/data/bym/` for both clients. The existing static data generator and legacy manifest remain unchanged. Publish those assets before distributing the mobile update.
