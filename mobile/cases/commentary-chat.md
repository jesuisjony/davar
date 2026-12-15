---
id: commentary-chat
title: "The commentary tab asks a question, shows grounded sources, and opens articles"
description: >
  With commentary and shared AI open, a reader opens Commentary, picks a starter
  question, receives a grounded answer with sources and citation sheet, and opens
  Shaul's articles from the overflow menu.
---
steps:
  - app.deeplink: "davar://verse"
  - app.press: Commentary
  - app.wait: "route:commentary"
  - app.see: "What do you want to understand today?"
  - app.see: "#commentary-input"
  - app.see: "#commentary-send"
  - app.press: "What is the Son of Man?"
  - app.press: "#commentary-send"
  - app.see: { text: "Sources (1)", timeoutMs: 10000 }
  - app.press: "Write feedback"
  - app.see: "#feedback-input"
  - app.press: "Cancel"
  - app.press: "Not helpful"
  - app.press: "#feedback-input"
  - app.type: { text: "Explain the source." }
  - app.press: "#feedback-send"
  - app.see: "Thanks, feedback sent"
  - app.see: { text: "Thanks, feedback sent", absent: true, timeoutMs: 3500 }
  - app.see: { text: "Write feedback", absent: true }
  - app.press: "#commentary-input"
  - app.type: { text: "What does this mean?" }
  - app.see: "#commentary-input"
  - app.see: { testId: commentary-input, text: "What does this mean?" }
  - app.see: "Sources (1)"
  - app.run: { flow: dismiss-keyboard.json }
  - app.see: "#commentary-input"
  - app.see: { testId: commentary-input, text: "What does this mean?" }
  - app.see: "#commentary-send"
  - app.press: "Sources (1)"
  - app.see: "Case note on Son of Man — Meaning"
  - app.press: "Case note on Son of Man — Meaning"
  - app.see: "Mock excerpt from the cited passage."
  - app.see: "Open source"
  - app.press: "Close"
  - app.press: "More options"
  - app.press: "Shaul’s articles"
  - app.see: { text: "Case study article", timeoutMs: 10000 }
  - app.press: "Case study article"
  - app.see: "Read source"
  - app.press: "Back"
  - app.press: "Back to chat"
  - app.see: "#commentary-input"

expected: |
  The follow-up draft stays visible while typing and after keyboard dismissal.
  The commentary chat streams a grounded answer with expandable sources, opens
  the citation excerpt sheet, and navigates to and from Shaul's articles via
  the overflow menu.
