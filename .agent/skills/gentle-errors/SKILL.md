---
name: gentle-errors
description: Present errors in Simple mode with plain words, an icon, a spoken message, and a Try again button without error codes or technical text.
---

# gentle-errors

Present errors in Simple mode with plain words, an icon, a spoken message, and a Try again button without error codes or technical text.

**When to apply:** Always when handling API failures, file parsing issues, network timeouts, or validation states in Simple mode.

## Rules

- Every error has plain words, an icon, a spoken message, and a **Try again** button.
- Never show error codes or technical text.

## Checklist

- [ ] Error state displays plain-word copy.
- [ ] Error state shows a clear icon.
- [ ] Error message is spoken aloud when audio is unlocked.
- [ ] A **Try again** button is provided.
- [ ] No HTTP status codes, stack traces, or technical error text appear.
