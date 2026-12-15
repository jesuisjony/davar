---
id: bym-reader
title: Open the French BYM reader
description: >
  The settings entry opens the book selector and the reader can be dismissed.
ticket: "549"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Français · BYM"
  - app.see: { text: "Choisir un livre" }
  - app.press: "Fermer"

expected: |
  The settings entry opens the book selector and the reader can be dismissed.
