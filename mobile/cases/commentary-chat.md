---
id: commentary-chat
title: "The commentary tab opens a chat with an input and a send control"
description: >
  With commentary and shared AI open, the Commentary tab shows the composer.
  Kept thin while the chat is redesigned; its owners extend it.
---
steps:
  - app.deeplink: "davar://verse"
  - app.press: Commentary
  - app.wait: "route:commentary"
  - app.see: "#commentary-input"
  - app.see: "#commentary-send"

expected: |
  The composer input and its send control are on screen.
