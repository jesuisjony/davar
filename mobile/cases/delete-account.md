---
id: delete-account
title: "Account deletion from Assemblies Settings"
description: >
  A leader stays signed in. A member can cancel or confirm permanent deletion.
---
steps:
  - app.deeplink: "davar://auth/callback?code=qa-leader"
  - app.see: { testId: assemblies-section-settings, timeoutMs: 10000 }
  - app.press: "#assemblies-section-settings"
  - app.press: "Delete account"
  - app.press: "#delete-account-confirm"
  - app.see: { text: "You still lead an assembly. Contact hi@davar.bible to arrange a change of leadership before deleting your account." }
  - app.press: "Cancel"
  - app.see: { text: "Linked identities" }
  - app.deeplink: "davar://account"
  - app.see: { text: "Sign out" }
  - app.press: "Delete account"
  - app.see: { testId: delete-account-confirm }
  - app.press: "Cancel"
  - app.see: { text: "Sign out" }
  - app.deeplink: "davar://auth/callback?code=qa-member"
  - app.see: { testId: assemblies-section-settings, timeoutMs: 10000 }
  - app.press: "#assemblies-section-settings"
  - app.press: "Delete account"
  - app.see: { text: "This permanently deletes your profile, sign-in details, provider connections, settings, memberships, requests, notifications, commentary conversations and feedback. You’ll be signed out on all devices. This cannot be undone." }
  - app.press: "Cancel"
  - app.see: { testId: delete-account-confirm, absent: true }
  - app.press: "Delete account"
  - app.press: "#delete-account-confirm"
  - app.see: { testId: assemblies-access, timeoutMs: 10000 }
  - app.see: { text: "Linked identities", absent: true }

expected: |
  Leaders see how to resolve leadership. Only a confirmed member deletion signs the user out.
