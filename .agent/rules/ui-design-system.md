---
trigger: always_on
---

# UI & Design Engineering Rules (Anti-AI Standard)

Whenever creating or modifying frontend components, layouts, or styles, strictly follow these rules:

## 1. Blacklist (Never Use)
- **No AI gradients:** No purple/indigo/cyan/pink neon gradients, glowing orbs, or mesh backgrounds.
- **No card soup:** Do not wrap every section in identical `rounded-xl shadow-lg` cards.
- **No icon-in-a-circle:** Never place icons inside translucent colored circles above feature text.
- **No marketing fluff:** No generic hero slogans, fake testimonials, or filler copy.
- **No placeholder data:** Never use "Lorem ipsum", "John Doe", or "Acme Corp". Use realistic, domain-specific data.

## 2. Dual-Theme Color System (Semantic Tokens Only)
Never hardcode hex colors inside components. Use CSS variables mapped to `:root` (light) and `.dark` (dark):

### Light Mode (Warm Paper & Ink)
- `--bg-canvas`: `#FAF9F6` (never pure `#FFFFFF`)
- `--bg-surface`: `#F2F0EB`
- `--bg-elevated`: `#FFFFFF`
- `--text-primary`: `#1A1A19`
- `--text-muted`: `#6E6E6A`
- `--border-subtle`: `rgba(26, 26, 25, 0.10)`
- `--border-strong`: `rgba(26, 26, 25, 0.22)`

### Dark Mode (Matte Obsidian — No Blue-Slate or Pure Black)
- `--bg-canvas`: `#111110` (never pure `#000000` or Tailwind `slate-950`)
- `--bg-surface`: `#1A1A18` (use subtle surface elevation, never drop shadows)
- `--bg-elevated`: `#222220`
- `--text-primary`: `#EDEDEC` (never harsh `#FFFFFF`)
- `--text-muted`: `#8E8E8A`
- `--border-subtle`: `rgba(255, 255, 255, 0.10)`
- `--border-strong`: `rgba(255, 255, 255, 0.22)`

### Accent & Semantic Status (Ink-First Monochrome)
- **Primary CTAs & Interactive Chrome:** Use Ink-First Monochrome instead of bright accent colors:
  - **Light Mode:** Background `#1A1A19`, Text `#FAF9F6`, Hover `#2E2E2C` (`--accent: #1A1A19`, `--accent-ink: #1A1A19`, `--accent-fg: #FAF9F6`, `--accent-hover: #2E2E2C`).
  - **Dark Mode:** Background `#EDEDEC`, Text `#111110`, Hover `#D6D6D2` (`--accent: #EDEDEC`, `--accent-ink: #EDEDEC`, `--accent-fg: #111110`, `--accent-hover: #D6D6D2`).
- **Chrome, Navigation & Eyebrows:** Keep logos, active sidebar bars, nav icons, and eyebrow labels in crisp Ink (`#1A1A19` / `#EDEDEC`) or muted graphite (`#6E6E6A` / `#8E8E8A`). Never add neon outer glows.
- **Semantic Status Tokens (Strictly for status dots & data states):**
  - **Active / Online / Locked Baseline (`--status-success`):** Forest Green (`#15803D` light / `#4ADE80` dark)
  - **Warning / Change Requests / Demo (`--status-warning`):** Muted Amber (`#B45309` light / `#FBBF24` dark)
  - **Recording / Destructive (`--status-danger`):** Muted Crimson (`#B91C1C` light / `#F87171` dark)
  - **Info / Clarifying (`--status-info`):** Studio Blue (`#1D4ED8` light / `#60A5FA` dark)

## 3. Dark Mode Implementation Standards
- Toggle via a `.dark` class on the `<html>` element.
- Persist user preference in `localStorage` and default to `window.matchMedia('(prefers-color-scheme: dark)')` on first visit.
- Ensure zero theme-flicker on page load and smooth `150ms` color transitions on toggle.

## 4. Typography & Layout
- **Font Pairing:** Use `Instrument Serif` (`.font-editorial`) for editorial headings, `Plus Jakarta Sans` (`.font-display` / body) for UI copy, and `JetBrains Mono` (`.font-mono`) for metadata, badges, timestamps, and numbers.
- **Tracking:** Use `tracking-tight` (`-0.02em`) on display/editorial headings and `tracking-widest text-[11px] uppercase` on micro-labels.
- **Spatial Rhythm & Surfaces:** Prefer architectural hairline dividers (`divide-x`, `divide-y`) and asymmetric or canvas-first layouts over generic 3-column grids. Keep border radii uniform (`rounded-sm`) across the app. Use `.studio-grid` (24px graph-paper grid) for studio intake decks and empty states so surfaces feel unified.

## 5. Interaction & Demo Polish
- Use tactile hover/active states (`.tactile-press` with `150ms` transitions, subtle border brightening, `translateY(1px)` active press).
- Replace generic loading spinners with structured progress indicators (`.api-beam`), skeleton states, or live monospace status logs.
- Support keyboard shortcuts (such as `⌘K` / `Ctrl+K`) where relevant.
