---
id: bym-reader
title: Open the French BYM reader
description: >
  Choosing French keeps Settings open. The full BYM catalog opens from the French book picker and can be dismissed.
ticket: "549"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Language, English"
  - app.press: "Français"
  - app.see: { text: "Langue" }
  - app.deeplink: "davar://verse-detail?id=genesis-2-1"
  - app.wait: "route:verse-detail"
  - app.see: { testId: reading-location-chip, text: "Genèse · ⁦2⁩" }
  - app.press: "#reading-location-chip"
  - app.press: "Lire l’édition BYM complète"
  - app.see: { text: "Choisir un livre" }
  - app.press: "Fermer"

expected: |
  Choosing French keeps Settings open. The full BYM catalog opens from the French book picker and can be dismissed.
