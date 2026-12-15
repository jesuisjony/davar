---
id: reader-location
title: Restore the book and chapter pill with a background tap
description: >
  The reader can hide and restore the location controls without leaving the passage.
ticket: "582"
---
steps:
  - app.deeplink: "davar://verse-detail?id=genesis-2-1"
  - app.wait: "route:verse-detail"
  - app.see: { testId: reading-location-chip, text: "Genesis · ⁦2⁩" }
  - app.press: "#verse-hide-location"
  - app.press: "#verse-show-location"
  - app.see: { testId: reading-location-chip, text: "Genesis · ⁦2⁩" }
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Full chapter"
  - app.deeplink: "davar://verse-detail?id=genesis-2-1"
  - app.wait: "route:verse-detail"
  - app.press: "#chapter-hide-location"
  - app.press: "#chapter-show-location"
  - app.see: { testId: reading-location-chip, text: "Genesis · ⁦2⁩" }

expected: |
  Both reader modes restore the location controls after a second tap.
