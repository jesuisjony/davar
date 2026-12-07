---
id: word-card
title: "Tapping a Hebrew word opens its word card"
description: >
  On the reader, a tap on a word fills the word sheet with that word's analysis.
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: "#verse-word"
  - app.see: "#word-card-header"

expected: |
  The word sheet shows the header of the tapped word's card.
