---
id: tab-back
title: Hardware back returns to the previous tab
description: >
  Opening Settings from Scripture and pressing back returns to Scripture.
  Back does not open Assemblies.
why: >
  Assemblies is the first registered tab. Android's back button used to focus
  that tab and show "Assemblies will be available soon" while the feature is hidden.
ticket: "494"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.back
  - app.wait: "route:verse"
  - app.see: { text: "Assemblies will be available soon.", absent: true }

expected: |
  Back from Settings returns to the Scripture tab. The hidden Assemblies screen does not appear.
