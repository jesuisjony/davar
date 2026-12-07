---
id: assemblies
title: "The assemblies tab reaches its access screen"
description: >
  A guest opening Assemblies passes the splash and lands on the access code
  screen. Kept thin while assemblies is redesigned; its owners extend it.
---
steps:
  - app.deeplink: "davar://verse"
  - app.press: Assemblies
  - app.wait: "route:assemblies"
  - app.see: { testId: assemblies-access, timeoutMs: 10000 }

expected: |
  The access code screen is shown.
