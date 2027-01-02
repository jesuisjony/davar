---
id: greek-word-card
title: Greek Gospel word cards show Hebrew equivalents from the Septuagint
description: >
  A reader opens Greek words in John and Matthew to find their leading Hebrew equivalents.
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

  - app.deeplink: "davar://settings"
  - app.wait: "route:settings"
  - app.deeplink: "davar://verse-detail?id=matthew-1-21"
  - app.wait: "route:verse-detail"
  - app.wait: "σώσει"
  - app.press: "σώσει"
  - app.wait: { target: "Hebrew equivalents (Septuagint)", scroll: true }
  - app.see: { text: "H3467" }
  - app.see: { text: "120" }

expected: |
  The cards list H1697 in John and H3467 in Matthew with their Septuagint occurrence counts.
