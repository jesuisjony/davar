---
id: settings-version
title: Settings shows the app version
description: >
  The Settings footer shows the release number shared with the web reader.
why: >
  Readers need a single version they can report without sorting through
  build numbers and update identifiers.
ticket: "510"
---
steps:
  - app.deeplink: "davar://verse"
  - app.wait: "route:verse"
  - app.press: Settings
  - app.wait: "route:settings"
  - app.press: "Language, English"
  - app.press: "Français"
  - app.see: { text: "Langue" }
  - app.press: "Langue, Français"
  - app.press: "English"
  - app.wait: { target: "#settings-version", scroll: true }
  - app.see: { testId: "settings-version", text: "{{env.EXPECTED_APP_VERSION}}" }
  - app.see: { text: "Runtime", absent: true }
  - app.see: { text: "Channel", absent: true }

expected: |
  Settings shows the version from version.txt without runtime or channel details.
