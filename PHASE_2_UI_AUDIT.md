# Phase 2 — UI/UX Audit: IT Student Resource Portal

**Audit Scope:** Full inspection of all 12 existing Next.js App Router pages, shared layout, navigation, cards, forms, admin views, and CSS utilities prior to Phase 2 redesign.

---

## 1. Desktop UI Weaknesses
1. **Broken Color Utility Classes Across Almost Every Page:** Existing code uses non-existent Tailwind v4 shades (`slate-855`, `slate-955`, `slate-455`, `slate-450`, `slate-350`, `slate-655`, `slate-970`, `indigo-650`, `indigo-550`, `indigo-850`, `rose-450`, `rose-455`, `rose-650`, `amber-450`, `emerald-450`). In Tailwind CSS v4, these produce **zero CSS rules**, resulting in unstyled transparent buttons, missing hover states, invisible text/borders, and inconsistent contrast.
2. **Inconsistent Theme Identity:** `NavbarClient`, `/login`, `/register`, `/profile`, and `/admin/*` are hardcoded dark (`bg-slate-950`/`bg-slate-900`), while `/` and `/subjects` mix light `bg-slate-50` backgrounds with dark-only navbars and broken dark utility shades.
3. **Missing Dedicated Resource Explorer:** Students can only discover resources by clicking into an individual subject (`/subjects/[id]`). Although `GET /api/resources` already supports search, type, semester, subject, and pagination (with Redis caching), there is no student-facing `/resources` discovery view.
4. **Under-Utilized Desktop Layout Hierarchy:**
   - `/subjects` places search and 9 semester buttons in a single cramped top bar with no sticky contextual filter rail or result summary.
   - `/subjects/[id]` stacks all 5 resource categories vertically even when 3–4 categories are empty, creating large vertical gaps of empty dashed placeholder boxes.
   - `NavbarClient` forces desktop users to open a slide-out modal drawer just to log in, reach `/profile`, or navigate to `/admin`.
   - Overuse of uppercase micro-labels (`text-[7px]`, `text-[8px]`, `text-[9px]`), clipped corners (`tech-clip`), and decorative watermarks (`LCN_NOTES`, `SYS_READY`, `MUTATION_LOCK_ENABLED`) reduces scannability and readability.

---

## 2. Mobile UI Weaknesses
1. **Compressed Desktop Layout:** The mobile interface renders the exact same stacked vertical sections, giant hero padding (`py-24`), desktop headings (`text-4xl`), and multi-card grids shrunk into 1 column.
2. **Excessive Vertical Scrolling:**
   - On `/`, a smartphone user must scroll past a tall hero (~650px+), 8 stacked semester cards (~1,400px+), a closing banner (~300px), a status bar, and a 4-column footer (~450px) — **over 2,800px of vertical scrolling** just to see the portal.
   - On `/subjects`, 9 wrapped semester buttons consume half the viewport before a single subject card appears.
   - On `/subjects/[id]`, empty category blocks stack vertically, forcing users to scroll past multiple empty boxes to reach actual notes or lab manuals.
   - On `/profile`, the identity card and password form stack with heavy padding and a 14-field edit form.
3. **Poor Mobile Navigation Model:** No bottom navigation bar; primary links (`Home`, `Subjects`) are hidden via `hidden sm:flex`, forcing users into a 3-dot drawer icon in the top-right corner (hard to reach with one thumb on modern tall screens).
4. **Unusable Mobile Admin Tables:** `/admin/subjects`, `/admin/resources`, `/admin/juniors`, and `/admin/admins` rely on wide multi-column HTML `<table>` elements with `overflow-x-auto`, forcing awkward horizontal scrolling and tiny tap targets on phones.
5. **Suboptimal Touch Targets & Form Ergonomics:** Many buttons use `py-1.5`/`text-[10px]` (~28–32px tall, below the 44px minimum touch target), and mobile inputs lack `inputMode`/`autoComplete` optimization.

---

## 3. Components Requiring Separate Desktop & Mobile Implementations

| Surface | Desktop Implementation (`>= md` / `768px`) | Mobile Implementation (`< md` / `< 768px`) | Shared Logic |
|---|---|---|---|
| **Navigation** | `DesktopNavbar` — clean sticky top bar with direct links (`Home`, `Subjects`, `Resources`, `Admin`), inline quick-search trigger (`Cmd+K`), and compact account dropdown. | `MobileHeader` (compact 56px top bar: brand, search trigger, avatar) + `MobileBottomNav` (fixed thumb-friendly 4-tab bar with safe-area padding). | `useAuth()`, `QuickSearchModal` |
| **Homepage** | `DesktopHome` — polished hero, quick search, progressive `ScrollReveal` sections (Semesters grid, Latest Resources, Resource Categories, IT'29→IT'30 Banner). | `MobileHomeDeck` — compact horizontal 4-section interactive deck (`Overview` → `Semesters` → `Resources` → `Portal`) with smooth slide transitions, visible left/right arrow controls, swipe gestures, tappable section tabs, and progress bar. | `HomeClient` (single shared `Promise.all` data fetch — zero duplicate requests) |
| **Subject Directory** | Multi-column layout with sticky left semester/search sidebar (`lg:grid-cols-[240px_1fr]`) + spacious 2/3-col subject grid. | Sticky compact search bar + horizontal scrollable semester pill strip + compact single-column list cards. | `SubjectsExplorer` state, `AbortController`, pagination, URL sync |
| **Resource Explorer (`/resources`)** | Sticky left filter rail (semester, resource type, sort) + search header + 2/3-col rich resource cards + pagination. | Compact search + horizontal type/semester filter chips + compact 2-row action cards + pagination. | `ResourcesExplorer` state, `AbortController`, pagination |
| **Subject Details (`/subjects/[id]`)** | Structured header + category jump pills + multi-column `ResourceCard` grid (hiding empty sections cleanly or collapsing them via filter pills). | Compact header + horizontal category filter tabs (`All`, `Notes`, `Syllabus`, `Labs`, `Papers`, `Ref`) + compact mobile resource list + cursor "Load More". | `SubjectResourcesClient` cursor pagination |
| **Admin Management Views** | Responsive sidebar + clean data tables with clear column hierarchy, search, modals, and pagination. | Compact horizontal mobile section bar + dedicated **mobile management cards** (`md:hidden`) replacing overflowing tables (`hidden md:block`). | Shared CRUD handlers, modals, `useAuth()`, pagination |

---

## 4. Existing Features Retained (100% Preserved)
- All 8 semesters with live subject & resource counts.
- Quick search from homepage + debounced URL-synced subject search/filtering with `AbortController` & working Retry button.
- All 5 `ResourceType` categories (`NOTES`, `SYLLABUS`, `LAB`, `QUESTION_PAPER`, `REFERENCE`) and external Google Drive links.
- IT'29 Seniors → IT'30 Juniors community closing section.
- Complete Junior onboarding registration (all 6 sections, hostel/room conditional logic, DOB, G-Suite & personal email, Drive photo link, socials).
- Junior profile card, profile editing, and password change with session sync.
- Complete Admin CMS: dashboard stats (`GET /api/resources/stats`), Subject CRUD, Resource CRUD, Juniors registry with search/inspector modal/deletion, and Admin operator management with self-delete/last-admin protection.
- All Phase 1 infrastructure guarantees: Redis caching, distributed rate limiting, JWT revocation, centralized `AuthContext`, pagination, `AbortController`, request timeouts, and security hardening.
