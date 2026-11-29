---
name: light-and-fast
description: Keep Simple mode fast on slow connections by lazy-loading Advanced view and charts, avoiding heavy dependencies or autoplay video, and using skeleton states.
---

# light-and-fast

Keep Simple mode fast on slow connections by lazy-loading Advanced view and charts, avoiding heavy dependencies or autoplay video, and using skeleton states.

**When to apply:** Always when adding dependencies, routes, code-splitting, media, or loading states in Simple mode.

## Rules

- Works on slow connections.
- Lazy-load the **Advanced view** and charts.
- Add no new heavy dependencies.
- No autoplay video.
- Use skeleton states instead of blank screens.

## Checklist

- [ ] **Advanced view** and chart libraries are lazy-loaded.
- [ ] No new heavy dependencies are added.
- [ ] No autoplay video is used.
- [ ] Loading transitions show skeleton states rather than blank screens.
