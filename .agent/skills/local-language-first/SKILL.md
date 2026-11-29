---
name: local-language-first
description: Choose and remember the user's language first in its own script using key-based translation files with English fallback.
---

# local-language-first

Choose and remember the user's language first in its own script using key-based translation files with English fallback.

**When to apply:** Always when implementing language selection, persistence, fonts, or localized UI copy in Simple mode.

## Rules

- Language is chosen first and remembered.
- Use the correct script with system font fallback.
- All text comes from key-based string files, never hardcoded.
- Missing keys fall back to English.

## Checklist

- [ ] Language screen is the first step and persists the user's choice.
- [ ] Each language renders in its own script with system font fallback.
- [ ] No UI strings are hardcoded in components; all text uses translation keys.
- [ ] Missing translation keys fall back cleanly to English.
