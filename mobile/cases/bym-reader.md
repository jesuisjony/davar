---
id: bym-reader
title: Open the French BYM reader
description: >
  Choosing French keeps Settings open. The standard picker shows localized books and BYM attribution and closes back to the same verse.
ticket: "585"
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
  - app.see: { text: "Bible de Yéhoshoua ha Mashiah, ANJC Production" }
  - app.press: "#reading-location-chip"
  - app.see: { testId: navigation-bcv-picker }
  - app.see: { text: "Bible de Yéhoshoua ha Mashiah, ANJC Production" }
  - app.see: { text: "Exode" }
  - app.press: "#navigation-close-button"
  - app.see: { testId: reading-location-chip, text: "Genèse · ⁦2⁩" }

expected: |
  Choosing French keeps Settings open. The standard picker shows localized books and BYM attribution and closes back to the same verse.
