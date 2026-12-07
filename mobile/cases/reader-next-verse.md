---
id: reader-next-verse
title: "A reader opens a chapter and swipes to the next verse"
description: >
  A verse link opens Genesis 2 on its first verse, and a swipe up makes the
  second verse the live page.
why: >
  The reader is the app's main screen; a chapter that does not open or a pager
  that does not move leaves nothing to read.
---
steps:
  # 1 Open Genesis 2
  - app.deeplink: "davar://verse-detail?id=genesis-2-1"
  - app.wait: "route:verse-detail"
  - app.see: { testId: reading-location-chip, text: "Genesis · ⁦2⁩" }
  - app.wait: { target: '"[1]"', enabled: true }

  # 2 Swipe to the next verse
  - app.idle: { quiet: 500 }
  - on: headless
    do:
      - app.swipe: { from: "200,400", to: "200,20" }
  - app.swipe: { from: "200,400", to: "200,20" }
  - app.wait: { target: '"[2]"', enabled: true }

expected: |
  The location chip names Genesis 2, and after the swipe verse 2 takes touches.
