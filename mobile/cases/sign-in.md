---
id: sign-in
title: "Sign in with a magic link"
description: >
  The account card lists each provider and sends only a valid email address.
---
steps:
  - app.deeplink: "davar://account"
  - app.wait: "route:account"
  - app.see: { testId: sign-in-email, timeoutMs: 10000 }
  - app.see: { text: "Google" }
  - app.see: { text: "Apple" }
  - app.see: { text: "Facebook" }
  - app.see: { text: "Telegram", absent: true }
  - app.see: { text: "X" }
  - app.press: "Send magic link"
  - app.see: { text: "Enter a valid email address, such as name@example.com." }
  - app.type: { testId: sign-in-email, text: "reader@" }
  - app.press: "Send magic link"
  - app.see: { text: "Enter a valid email address, such as name@example.com." }
  - app.type: { testId: sign-in-email, text: "example.com" }
  - app.press: "Send magic link"
  - app.see: { text: "Check your email for a sign-in link.", timeoutMs: 5000 }

expected: |
  Empty and malformed addresses show validation feedback. Only the valid
  address reaches the server, which confirms the magic link was sent.
