---
name: voice-first
description: Ensure every Simple mode screen speaks itself on entry after a user tap, exposes Listen again, shows the same text visually, and cancels speech on navigation.
---

# voice-first

Ensure every Simple mode screen speaks itself on entry after a user tap, exposes Listen again, shows the same text visually, and cancels speech on navigation.

**When to apply:** Always when building or modifying any Simple mode screen, navigation handler, or audio playback flow.

## Rules

- Every screen speaks itself on entry and has a **Listen again** button.
- Sound starts only after a user tap.
- The same information is always visible too.
- Speech is cancelled when the user navigates away.

## Checklist

- [ ] Screen speaks its content on entry once audio has been unlocked by a user tap.
- [ ] **Listen again** button is present in the header and replays the current screen's speech.
- [ ] All spoken information is also visible on screen.
- [ ] Active speech is cancelled immediately when navigating away.
