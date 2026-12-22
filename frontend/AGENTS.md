# Cardén Frontend — Next.js App Router Playbook (`frontend/AGENTS.md`)

All code inside `frontend/` MUST follow **Cardén v1.1 Visual Standard** (`card-protoype/carde_n_v1_1_interactive_3d_prototype.html`) and stay strictly synchronized with `docs/openapi.yaml`.

---

## 1. Visual & Ergonomic Invariants (v1.1)
1. **Locked Dual-Product Dimensions:**
   - **Personal Card (`personal`, `balanced-banner`):** Portrait `276×438px` (`1 : 1.586`).
   - **Business Card (`business`, `left-rail-split`):** Landscape `438×276px` (`1.586 : 1`), responsive on `<470px` screens.
2. **Solid 3D Prism Mechanics:**
   - CSS `preserve-3d` with perimeter 3D edge walls (4 straight sides + rounded corner arc segments + internal Z-slices) shaded by `theme_preset.tokens.edge_3d.{top, side, bottom}`.
   - Free pointer grab & drag with `auto-snap` to nearest face (`0°` / `180°`), click-to-flip, and `stopPropagation()` on interactive buttons/links inside card faces.
3. **Locked Ergonomics & Accessibility:**
   - Uniform `20px` card padding; strict 5-level typography scale (`.t-display` 20px, `.t-body-md` 13px, `.t-body` 12px, `.t-caption` 11px, `.t-mono` 10px).
   - Touch targets: Primary link `≥48px`, secondary links & 3 business direct channels `≥44px`, 5 social icon buttons `40×40px`.
   - QR Code: `96×96px` inside a pure `#FFFFFF` box with `≥10px` quiet zone (never place patterns/motifs inside the QR box).
   - Action Bar (`Save Contact (.vcf)`, `Flip ↻`, `Copy`) sits OUTSIDE the rotating 3D card surface in the mobile thumb zone.

---

## 2. Directory Structure (`frontend/src/`)
```text
src/
├── app/
│   ├── (public)/[slug]/        # Public 3D Card Viewer (SSR/SEO + interactive 3D client stage)
│   ├── (auth)/                 # /login, /register, /forgot-password, /reset-password
│   ├── dashboard/              # User Dashboard: cards list, analytics, billing, settings
│   ├── studio/[id]/            # Live 3D Card Editor (content, theme, WCAG overrides, links, socials)
│   └── admin/                  # Admin Panel (overview, users, cards moderation, themes, plans, tx)
├── components/
│   ├── card-3d/                # Reusable solid 3D Card engine, Personal/Business faces, v1.1 icons, QR
│   └── ui/                     # Shared lightweight UI primitives
├── lib/
│   └── api-client.ts           # Typed fetch wrapper with JWT refresh retry
└── types/
    └── api.ts                  # TypeScript types mirrored from docs/openapi.yaml
```

---

## 3. Engineering Discipline
- **Never duplicate backend business logic:** Rely on backend error codes (`QUOTA_EXCEEDED`, `TIER_REQUIRED`, `SLUG_TAKEN`, `VALIDATION_ERROR`) for authoritative enforcement while giving immediate UX feedback.
- **No unnecessary bloat:** Keep dependencies minimal for fast builds and lean `output: "standalone"` VPS memory usage.
- **Always verify:** Every frontend milestone must pass `npm run lint` and `npm run build` cleanly.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
