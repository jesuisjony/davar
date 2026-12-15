---
id: french-language
title: Switch the interface to French and back
description: >
  The language label changes to French and the original English selection can be restored.
ticket: "550"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Language, English"
  - app.press: "Français"
  - app.see: { text: "Langue" }
  - app.press: "Langue, Français"
  - app.press: "English"

expected: |
  The language label changes to French and the original English selection can be restored.
