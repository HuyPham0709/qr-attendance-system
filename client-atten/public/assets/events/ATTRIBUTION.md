# Event Media Attribution & Rights Documentation

All images contained in this directory (`client-atten/public/assets/events/`) are production-ready raster assets created specifically for the **QR Attendance System (Venue Signal & Editorial Ticket)** product suite.

## Asset Registry

| File Name | Dimensions | Format | File Size | Description & Usage Context | Licensing / Rights |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tech-summit-hero.jpg` | 1792×1024 (16:9) | JPEG (Raster) | ~952 KB | **Main Hero Banner:** Tech Summit 2026 keynote stage, auditorium, and conference audience. | Project Dedicated Asset (Antigravity AI Creative Engine) — Royalty-Free for Project Production Use. |
| `workshop-ai-hall.jpg` | 1792×1024 (16:9) | JPEG (Raster) | ~915 KB | **Session Gallery 1:** Developer hands-on workshop hall, collaborative seminar tables with laptops. | Project Dedicated Asset (Antigravity AI Creative Engine) — Royalty-Free for Project Production Use. |
| `venue-registration-gate.jpg` | 1792×1024 (16:9) | JPEG (Raster) | ~989 KB | **Session Gallery 2:** Convention center entrance registration turnstiles with attendees showing QR passes. | Project Dedicated Asset (Antigravity AI Creative Engine) — Royalty-Free for Project Production Use. |
| `innovation-keynote.jpg` | 1792×1024 (16:9) | JPEG (Raster) | ~795 KB | **Session Gallery 3:** Tech symposium expert panel discussion on stage with microphones. | Project Dedicated Asset (Antigravity AI Creative Engine) — Royalty-Free for Project Production Use. |
| `event-fallback.jpg` | 1792×1024 (16:9) | JPEG (Raster) | ~1.06 MB | **Production Fallback:** Wide-angle architectural event venue hall ready for guests. Used by `SafeImage` when an external image URL fails. | Project Dedicated Asset (Antigravity AI Creative Engine) — Royalty-Free for Project Production Use. |
| `ai-workshop-2026.png` | 1672×941 (16:9) | PNG (Raster) | ~1.91 MB | Banner for Workshop AI Ứng Dụng 2026 draft. Fictional editorial workshop scene; no embedded event details. | Generated with Codex built-in imagegen for this project. |
| `digital-product-forum-2026.png` | 1672×941 (16:9) | PNG (Raster) | ~1.97 MB | Banner for Diễn Đàn Sản Phẩm Số 2026 draft. Fictional editorial panel scene; no embedded event details. | Generated with Codex built-in imagegen for this project. |

## Technical Specification & Delivery Compliance
- **No external hotlinking:** All assets are stored locally in the Vite client public directory and served directly as static assets.
- **Content-Type Guarantee:** Requests to `/assets/events/*` return `Content-Type: image/jpeg` with HTTP 200 OK.
- **Natural Resolution:** All assets exceed the minimum requirement of 1600×900 for hero and 1200px longest edge for gallery.
- **Zero Placeholder SVGs:** Completely replaces all mock/placeholder vector approximations with genuine high-resolution photographic representations.
