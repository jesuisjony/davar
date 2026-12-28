---
id: meeting-link
title: "A member cannot open the meeting link"
description: >
  A rejected native URL open request triggers a meeting link error.
---
steps:
  - app.deeplink: "davar://verse"
  - app.press: Assemblies
  - app.wait: "route:assemblies"
  - app.see: { testId: assemblies-access, timeoutMs: 10000 }
  - app.deeplink: "davar://auth/callback?code=qa-meeting"
  - app.see: { testId: pinned-assembly-meeting, timeoutMs: 10000 }
  - app.press: "#pinned-assembly-meeting"
  - app.see: { text: "Open meeting link", timeoutMs: 5000 }
  - app.press: "Open meeting link"
  - app.see: { text: "Could not open the meeting link. Try again.", timeoutMs: 5000 }

expected: |
  The member sees a meeting link error and can retry.
