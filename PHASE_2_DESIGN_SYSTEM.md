# Phase 2 — Design System Specification

This document defines the unified visual language, tokens, breakpoints, component standards, and motion rules for both the **Desktop** and **Mobile** experiences of the IT Student Resource Portal.

---

## 1. Visual Direction & Color Palette
A dark-first, high-contrast academic technology aesthetic inspired by modern developer platforms (clean surfaces, hairline borders, disciplined accent usage, zero broken Tailwind shade typos).

| Token / Role | Value / Tailwind Class | Usage |
|---|---|---|
| **Canvas Background** | `#090d16` (`--surface-canvas`) | Root page background |
| **Primary Surface** | `#0f1623` (`--surface-card`) | Cards, panels, modals, navbars |
| **Elevated Surface** | `#161f30` (`--surface-elevated`) | Hover surfaces, inputs, active pills, dropdowns |
| **Hairline Border** | `rgba(148, 163, 184, 0.14)` (`border-slate-800/80`) | Crisp 1px structural dividers |
| **Border Hover / Focus** | `rgba(99, 102, 241, 0.45)` (`border-indigo-500/50`) | Interactive focus & hover outlines |
| **Text Primary** | `#f8fafc` (`text-slate-50`) | Headings, primary titles |
| **Text Secondary** | `#cbd5e1` (`text-slate-300`) | Body copy, metadata values |
| **Text Muted** | `#94a3b8` (`text-slate-400`) | Labels, captions, helper text (WCAG AA compliant on `#090d16` and `#0f1623`) |
| **Brand Accent** | Indigo `#6366f1` (`indigo-500` / `indigo-600`) | Primary CTAs, active nav indicators, focus rings |
| **Semantic — Syllabus** | Emerald (`emerald-400` / `emerald-500/15`) | Syllabus category badge |
| **Semantic — Notes** | Indigo (`indigo-400` / `indigo-500/15`) | Notes category badge |
| **Semantic — Lab** | Violet (`violet-400` / `violet-500/15`) | Lab manual badge |
| **Semantic — Question Paper** | Amber (`amber-400` / `amber-500/15`) | Exam paper badge |
| **Semantic — Reference** | Rose (`rose-400` / `rose-500/15`) | Reference textbook badge |
| **Semantic — Danger** | Rose (`rose-500` / `rose-600`) | Destructive confirmations & errors |

---

## 2. Typography Scale
- **Primary UI Font:** `Geist` (`--font-geist-sans`)
- **Technical / Code / Metadata Font:** `Geist Mono` (`--font-geist-mono`)
- **Scale Discipline:** No sub-10px unreadable micro-text (`text-[7px]`/`text-[8px]` eliminated). Minimum readable badge/label size is `11px` (`text-[11px]`) or `12px` (`text-xs`).

| Role | Desktop | Mobile |
|---|---|---|
| **Hero Title** | `text-4xl lg:text-5xl font-bold tracking-tight leading-[1.1]` | `text-2xl font-bold tracking-tight leading-[1.15]` |
| **Page Heading (H1)** | `text-2xl sm:text-3xl font-bold tracking-tight` | `text-xl font-bold tracking-tight` |
| **Section Heading (H2)** | `text-xl font-semibold tracking-tight` | `text-base font-semibold tracking-tight` |
| **Card Title (H3)** | `text-[15px] font-semibold leading-snug` | `text-sm font-semibold leading-snug` |
| **Body Copy** | `text-sm leading-relaxed` | `text-[13px] leading-relaxed` |
| **Metadata / Code Badge** | `text-xs font-mono` | `text-[11px] font-mono` |

---

## 3. Responsive Breakpoints & Container Strategy

| Breakpoint | Width | Layout Role |
|---|---|---|
| `xs` (small mobile) | `320px – 374px` | Ultra-compact spacing (`px-3.5`), 4-item bottom nav, horizontal deck |
| `sm` (standard mobile) | `375px – 767px` | Mobile-first app shell (`MobileHeader` + `MobileBottomNav` + `MobileHomeDeck` + mobile cards) |
| `md` (tablet / compact laptop) | `768px – 1023px` | Desktop shell activates (`DesktopNavbar`, progressive scroll homepage, 2-col grids) |
| `lg` (laptop) | `1024px – 1279px` | Sticky filter sidebars, 3-col subject/resource grids, admin sidebar + data tables |
| `xl / 2xl` (desktop) | `1280px – 1920px+` | Capped max-width `max-w-7xl` (1280px) centered so lines never stretch excessively |

---

## 4. Spacing, Touch Targets & Safe Areas
- **Minimum Mobile Touch Target:** `min-h-[44px]` on all primary mobile buttons, bottom-nav items, deck arrows, filter chips, and form inputs.
- **Safe-Area Insets:** Fixed `MobileBottomNav` uses `pb-[env(safe-area-inset-bottom)]` and main layout applies `pb-20 md:pb-0` so content is never obscured by the bottom bar or iOS home indicator.
- **Dynamic Viewport Stability:** Uses `min-h-dvh` instead of rigid `100vh` to prevent jumpiness when mobile browser address bars collapse/expand.

---

## 5. Component & Surface Standards
- **Cards:** Clean `rounded-xl` (12px) or `rounded-2xl` (16px) with `bg-[#0f1623] border border-slate-800/80` and subtle hover lift/border highlight (`hover:border-indigo-500/40`). Eliminated jagged `tech-clip` polygon clipping that cut off corners on small cards.
- **Buttons:**
  - *Primary:* `bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl`
  - *Secondary:* `bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-xl`
  - *Ghost:* `text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-lg`
  - *Danger:* `bg-rose-600 hover:bg-rose-500 text-white rounded-xl`
- **Inputs:** Consistent `h-11` (44px) on mobile & `h-10` (40px) on desktop, `bg-slate-950/80 border border-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl`.
- **Focus Indicators:** Global `:focus-visible` `2px solid #6366f1` outline with `2px` offset for keyboard accessibility.

---

## 6. Motion & Animation Rules
- **Desktop:**
  - Progressive scroll reveals (`ScrollReveal`) using `IntersectionObserver` with subtle `12px` upward fade (`duration-500 ease-out`, no heavy blur filter that harms paint performance).
  - Subtle `150ms–200ms` CSS transitions on borders, backgrounds, and arrows.
  - `CursorTrail` kept strictly desktop-only (`hidden md:block`, disabled on touch & `prefers-reduced-motion`, pauses when idle).
- **Mobile:**
  - Horizontal deck uses GPU-composited `transform: translate3d(-N00%, 0, 0)` (`duration-300 cubic-bezier(0.22, 1, 0.36, 1)`).
  - Zero blur animations, zero infinite pulse spam, instant snap under `prefers-reduced-motion: reduce`.
