---
id: bym-reader
title: Open the French BYM reader
description: >
  French book names appear in the picker. The BYM credit belongs in Text Sources alone.
ticket: "639"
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
  - app.see: { text: "Bible de Yéhoshoua ha Mashiah, ANJC Production", absent: true }
  - app.press: "#reading-location-chip"
  - app.see: { testId: navigation-bcv-picker }
  - app.see: { text: "Bible de Yéhoshoua ha Mashiah, ANJC Production", absent: true }
  - app.see: { text: "Exode" }
  - app.press: "#navigation-close-button"
  - app.see: { testId: reading-location-chip, text: "Genèse · ⁦2⁩" }
  - app.deeplink: "davar://sources"
  - app.wait: "route:sources"
  - app.see: { text: "Traduction française" }
  - app.see: { text: "Bible de Yéhoshoua ha Mashiah, ANJC Production" }

expected: |
  French book names appear in the picker. The BYM credit belongs in Text Sources alone.
