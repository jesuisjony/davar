---
id: commentary-verse
title: "Only the verse icon attaches a verse to Commentary"
description: >
  Start a new conversation and revisit the tab after attaching a verse.
---
steps:
  - app.deeplink: "davar://verse-detail?id=genesis-2-1"
  - app.wait: "route:verse-detail"
  - app.press: "Open Commentary with this verse"
  - app.wait: "route:commentary"
  - app.see: "Genesis 2:1"
  - app.see: "What does Genesis 2:1 mean?"
  - app.press: "New conversation"
  - app.see: "What is the Son of Man?"
  - app.deeplink: "davar://verse-detail?id=genesis-2-1"
  - app.wait: "route:verse-detail"
  - app.press: "Open Commentary with this verse"
  - app.wait: "route:commentary"
  - app.see: "Genesis 2:1"
  - app.press: Scripture
  - app.wait: "route:verse"
  - app.press: Commentary
  - app.wait: "route:commentary"
  - app.see: "What is the Son of Man?"

expected: |
  Only the icon opens an empty composer with a verse chip. Both new chat and
  returning through the tab show the general starters.
