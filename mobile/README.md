# Mobile reader checks

These captures show the mobile app running in Expo web in Chrome at 390 × 844. The same mobile code served both runs. For the before run, Playwright served the two interlinear book files from commit 5694472fa7668e5396e311be5d3a3cf8704baf58. For the after run, it served the working tree files.

Each group shows the verse with Interlinear enabled, the initial card, and the card after an upward drag. The selected words are ἀρχῇ in John 1:1 and the opening word in Genesis 1:1 and Hutter John 1:1. Hutter shows plain Hebrew text and dictionary senses, with no selected contextual sense. Compare the articles preceding Parole and Palabra in the John verse captures.

Lynkeus ran both cases on its headless host. The first run needed a retry when the interlinear host missed its startup deadline. The step log records the second run, which passed both cases on the first attempt.

SHA-256 of each after row, serialized with Python json.dumps(row, ensure_ascii=False, separators=(",", ":")) and encoded as UTF-8 without a trailing newline

- john 1:1 `412bbd9df929a7b7b731c0ec04bb18ba0fac385b40eeae79193f15990c7fbf05`
- genesis 1:1 `23fb1f67193e7bd24ecf6ced1f84ac2e7e382f1a73ea7ca09ff332e64cf6a8cb`
