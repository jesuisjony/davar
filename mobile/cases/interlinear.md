---
id: interlinear
title: Read interlinear Hebrew and Greek
description: >
  A reader enables glosses and opens word analysis from both original languages.
ticket: "714"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Gospel language, Hebrew"
  - app.press: "#settings-option-greek"
  - app.see: { text: "Greek" }
  - app.press: "Interlinear"
  - app.deeplink: "davar://verse-detail?id=genesis-1-1"
  - app.wait: "route:verse-detail"
  - app.wait: "In the beginning"
  - app.wait: "created"
  - app.see: "#interlinear-gloss"
  - app.press: "בְּרֵאשִׁית"
  - app.see: "#word-card-header"
  - app.see: { testId: word-card-gloss, text: "In the beginning" }
  - app.see: { text: "Meanings" }
  - app.see: { testId: word-card-derivation, absent: true }
  - app.wait: { target: "More information", scroll: true }
  - app.press: "More information"
  - app.wait: { target: "#word-card-derivation", scroll: true }
  - app.see: { testId: word-card-derivation, text: "Derivation" }
  - app.deeplink: "davar://settings"
  - app.wait: "route:settings"
  - app.deeplink: "davar://verse-detail?id=john-1-1"
  - app.wait: "route:verse-detail"
  - app.wait: "beginning"
  - app.wait: "was"
  - app.wait: "ἀρχῇ"
  - app.press: "ἀρχῇ"
  - app.see: "#word-card-header"
  - app.see: { testId: word-card-gloss, text: "beginning" }
  - app.see: { text: "Meanings" }
  - app.see: { testId: word-card-derivation, absent: true }
  - app.wait: { target: "More information", scroll: true }
  - app.press: "More information"
  - app.wait: { target: "#word-card-derivation", scroll: true }
  - app.see: { testId: word-card-derivation, text: "Derivation" }

  - app.deeplink: "davar://settings"
  - app.wait: "route:settings"
  - app.press: "Gospel language, Greek"
  - app.press: "#settings-option-hebrew"
  - app.press: "Gospel text, Delitzsch"
  - app.press: "#settings-option-hutter"
  - app.see: { text: "Hutter" }
  - app.deeplink: "davar://verse-detail?id=john-1-1"
  - app.wait: "route:verse-detail"
  - app.wait: "בְּרֵאשִׁית"
  - app.see: { testId: interlinear-gloss, absent: true }
  - app.press: "בְּרֵאשִׁית"
  - app.see: "#word-card-header"
  - app.see: { text: "H7225" }
  - app.see: { testId: word-card-gloss, text: "Beginning" }

expected: |
  Genesis shows “In the beginning” and “created”. John shows “beginning” and “was”. Both word cards include derivation. Hutter shows no inline glosses and still opens the dictionary.
