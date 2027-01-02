---
id: greek-word-card
title: Greek Gospel word cards show Hebrew equivalents from the Septuagint
description: >
  A reader opens the Greek card for logos in John and finds its leading Hebrew equivalent.
ticket: "784"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Gospel language, Hebrew"
  - app.press: "#settings-option-greek"
  - app.see: { text: "Greek" }
  - app.deeplink: "davar://verse-detail?id=john-1-1"
  - app.wait: "route:verse-detail"
  - app.wait: "λόγος"
  - app.press: "λόγος"
  - app.see: "#word-card-header"
  - app.wait: { target: "Hebrew equivalents (Septuagint)", scroll: true }
  - app.see: { text: "H1697" }
  - app.see: { text: "668" }

expected: |
  The word card lists H1697 with its Septuagint occurrence count.
