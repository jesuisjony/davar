---
id: word-card
title: "Tapping a Hebrew word opens its word card"
description: >
  On the reader, a tap on a word fills the word sheet with that word's analysis.
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.see: "#verse-word"
  - app.press: "בְּרֵאשִׁית"
  - app.see: "#word-card-header"
  - app.see: { text: "Meanings" }
  - app.see: { testId: word-card-gloss, text: "Beginning" }
  - app.see: { testId: word-card-derivation, absent: true }
  - app.press: Instances
  - app.see: { text: "Total 81 · Tanaj 51 · Besorah 30" }
  - app.see: { text: "Gen 1:1" }
  - app.press: "Prov 1:7"
  - app.wait: "route:verse-detail"
  - app.see: { testId: reading-location-chip, text: "Proverbs · ⁦1⁩" }

expected: |
  The card shows the word header and token counts. Tapping Prov 1:7 opens Proverbs 1.
