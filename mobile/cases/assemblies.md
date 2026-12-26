---
id: assemblies
title: "Qahal v2 assemblies flows: sections, access, area slider, withdraw confirm, founding year, add person"
description: >
  Verifies the guest access screen and authenticated Qahal v2 flows: free radius
  slider in Set area, 18B withdraw request confirmation, 20 founding year edit,
  and 21B add person sheet.
---
steps:
  - app.deeplink: "davar://verse"
  - app.press: Assemblies
  - app.wait: "route:assemblies"
  - app.see: { testId: assemblies-access, timeoutMs: 10000 }
  - app.type: { testId: assemblies-code-input, text: "0123456" }
  - app.see: { text: "Continue" }
  - app.press: Continue
  - app.see: { text: "Back" }
  - app.press: Back
  - app.type: { testId: assemblies-code-input, text: "01234567" }
  - app.see: { text: "Back" }
  - app.press: Back
  - app.deeplink: "davar://auth/callback?code=qa-leader"
  - app.see: { testId: pinned-assembly-palermo, timeoutMs: 10000 }
  - app.press: Notifications
  - app.see: { text: "No notifications yet." }
  - app.press: Notifications
  - app.see: { text: "No notifications yet.", absent: true }
  - app.press: Endorsements
  - app.see: { text: "No endorsement requests." }
  - app.press: Endorsements
  - app.see: { text: "No endorsement requests.", absent: true }
  - app.see: { text: "Linked identities", absent: true }
  - app.see: { testId: assemblies-area-row, absent: true }
  - app.press: "#assemblies-section-settings"
  - app.see: { text: "Linked identities" }
  - app.see: { text: "Visible nearby" }
  - app.see: { text: "Show nearby people my name and city." }
  - app.see: { text: "Share my Telegram contact", absent: true }
  - app.see: { text: "Allow Telegram notifications", absent: true }
  - app.see: { text: "Profile" }
  - app.see: { text: "David" }
  - app.see: { text: "Buenos Aires" }
  - app.see: { text: "Verified leader" }
  - app.see: { text: "Not set" }
  - app.see: { text: "Google" }
  - app.see: { text: "Connect" }
  - app.see: { text: "Linked" }
  - app.see: { testId: sign-in-email, absent: true }
  - app.press: "Change email"
  - app.see: { testId: sign-in-email }
  - app.see: { text: "Telegram", absent: true }
  - app.press: "#assemblies-section-discover"
  - app.see: { text: "Linked identities", absent: true }
  - app.see: { testId: assemblies-area-row, timeoutMs: 10000 }
  - app.see: { text: "No assemblies found for this search." }
  - app.see: { text: "Try a wider area" }
  - app.see: { text: "Change area" }
  - app.press: "#assemblies-tab-online"
  - app.see: { text: "Refresh assemblies" }
  - app.see: { text: "No assemblies found for this search." }
  - app.see: { text: "Try a wider area", absent: true }
  - app.see: { text: "Change area", absent: true }
  - app.press: "#assemblies-tab-local"
  - app.press: "#assemblies-area-row"
  - app.see: { testId: radius-slider, timeoutMs: 5000 }
  - app.see: { testId: radius-value-text, timeoutMs: 5000 }
  - app.press: "#save-area-button"
  - app.see: { testId: assemblies-area-row }
  - app.press: "#assemblies-section-mine"
  - app.see: { testId: pinned-assembly-pending-1, timeoutMs: 5000 }
  - app.press: "#pinned-assembly-pending-1"
  - app.see: { testId: assembly-withdraw-trigger, timeoutMs: 5000 }
  - app.press: "#assembly-withdraw-trigger"
  - app.see: { testId: withdraw-confirm-sheet, timeoutMs: 5000 }
  - app.press: "#withdraw-cancel-button"
  - app.press: "#assembly-withdraw-trigger"
  - app.see: { testId: withdraw-confirm-button, timeoutMs: 5000 }
  - app.press: "#withdraw-confirm-button"
  - app.press: "#assembly-detail-back"
  - app.see: { testId: pinned-assembly-palermo, timeoutMs: 5000 }
  - app.press: "#pinned-assembly-palermo"
  - app.see: { testId: manage-established-input, timeoutMs: 5000 }
  - app.type: { testId: manage-established-input, text: "2021" }
  - app.press: "#manage-save-button"
  - app.press: "#manage-tab-people"
  - app.see: { testId: manage-add-person-trigger, timeoutMs: 5000 }
  - app.press: "#manage-add-person-trigger"
  - app.see: { testId: add-person-sheet, timeoutMs: 5000 }
  - app.type: { testId: add-person-username-input, text: "David" }
  - app.press: "#add-person-submit-button"
  - app.see: { text: "Several accounts match this name. Ask the person to request to join." }
  - app.see: { testId: add-person-sheet }
  - app.type: { testId: add-person-username-input, text: "@Miriam" }
  - app.press: "#add-person-submit-button"
  - app.see: { text: "Miriam", timeoutMs: 5000 }

expected: |
  Guest reaches sign-in with Continue at seven digits and automatically at eight. An authenticated leader can link identities only in Settings, open the free
  radius slider, confirm join request withdrawal via 18B, edit the founding year
  on Manage (20), and add a person via the 21B sheet.
