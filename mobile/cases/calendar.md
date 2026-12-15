---
id: calendar
title: "Calendar month labels and Sources"
description: >
  Select Jerusalem, inspect a pending date and Sources, then navigate
  to a confirmed date with only a month number and back.
---
steps:
  - app.deeplink: "davar://verse"
  - app.press: Calendar
  - app.wait: "route:widgets"
  - app.see: { testId: calendar-city-search, timeoutMs: 10000 }
  - app.type: { testId: calendar-city-search, text: "Jerusalem" }
  - app.see: { text: "Jerusalem", timeoutMs: 5000 }
  - app.press: "Jerusalem, Israel"
  - app.see: { text: "Month ?", timeoutMs: 5000 }
  - app.see: { text: "Waiting for a report from Israel" }
  - app.press: "Source, Observations and references"
  - app.see: { text: "Sources" }
  - app.see: { text: "Last sync" }
  - app.press: "Back to calendar"
  - app.press: "Next day"
  - app.see: { text: "Month 10" }
  - app.see: { testId: calendar-day-skeleton, absent: true }
  - app.see: { text: "New moon confirmed" }
  - app.press: "Previous day"
  - app.see: { text: "Month ?" }
