# Phase A — Slice 2: Frontend Root Route Collision Correction

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-28\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Scope:** Resolve P0 duplicate `/` route collision in Next.js App Router\

---

## 1. Root Cause

Two `page.tsx` files in `frontend/src/app` resolved to the same `/` URL path because Next.js App Router route groups (`(dashboard)`) do not contribute URL segments:

- [`frontend/src/app/page.tsx`](<../frontend/src/app/page.tsx>) (`RootLandingPage`) → `/`
- `frontend/src/app/(dashboard)/page.tsx` (`DashboardRootRedirect`, containing `redirect('/dashboard')`) → `/`

Meanwhile, the canonical dashboard page already existed at [`frontend/src/app/(dashboard)/dashboard/page.tsx`](<../frontend/src/app/(dashboard)/dashboard/page.tsx>) (`/dashboard`), and every navigation link, auth guard, and post-login redirect already targeted `/dashboard` or `/`.

---

## 2. Documented Route Contract

Evidence from [`DOCS/PAGES.md`](<../DOCS/PAGES.md>) (§2.1, §3.1, §3.3, §4, §5.1) and existing implementation:

1. **`/` is the public Landing page** (`DOCS/PAGES.md` §2.1, §3.3, §5.1; `isProtectedRoute('/') === false` in [`auth-routes.ts`](<../frontend/src/lib/auth-routes.ts>)).
2. **`/dashboard` is the canonical Dashboard route** (`DOCS/PAGES.md` §2.1, §4; `frontend/src/app/(dashboard)/dashboard/page.tsx`).
3. **Authenticated users visiting `/` remain on the landing page** ([`LandingHeader.tsx:39`](<../frontend/src/components/landing/LandingHeader.tsx>) renders a `Dashboard` link to `/dashboard` when signed in; no redirect exists on `/`).
4. **Unauthenticated users visiting `/dashboard` are redirected to login** (`PROTECTED_ROUTE_PATTERNS` includes `/^\/dashboard(\/|$)/` in [`auth-routes.ts:12`](<../frontend/src/lib/auth-routes.ts>); [`AppShell.tsx:57`](<../frontend/src/components/shared/AppShell.tsx>) wraps `(dashboard)` routes in [`RequireAuth`](<../frontend/src/components/auth/RequireAuth.tsx>), which hides children and calls `router.replace('/login?next=%2Fdashboard')`).
5. **No `/onboarding` route exists in the codebase:** after registration ([`register/page.tsx:59-60`](<../frontend/src/app/(auth)/register/page.tsx>)), users are logged in and pushed to `/dashboard` (or `/login` if auto-login fails), where `DashboardPage` renders empty states for missing vehicles/trips.

---

## 3. Before / After Route Ownership

| URL | Before | After |
|-----|--------|-------|
| `/` | **COLLISION:** `app/page.tsx` AND `app/(dashboard)/page.tsx` | **Unique:** [`frontend/src/app/page.tsx`](<../frontend/src/app/page.tsx>) (`RootLandingPage`) |
| `/dashboard` | [`frontend/src/app/(dashboard)/dashboard/page.tsx`](<../frontend/src/app/(dashboard)/dashboard/page.tsx>) (`DashboardPage`) | **Unique:** [`frontend/src/app/(dashboard)/dashboard/page.tsx`](<../frontend/src/app/(dashboard)/dashboard/page.tsx>) (`DashboardPage`) |

---

## 4. Authentication & Onboarding Redirect Behavior

- **Unauthenticated `/dashboard`:** `RequireAuth` renders `LoadingState` (never `{children}`) and replaces to `/login?next=%2Fdashboard`.
- **Authenticated `/dashboard`:** `RequireAuth` renders `{children}` (`DashboardPage`).
- **Login:** `login/page.tsx` calls `router.push(postSignInPath(window.location.search))` → returns to validated `next` path or `/dashboard` by default (`safeNextPath` rejects `/login`, `/register`, and off-origin URLs).
- **Registration:** `register/page.tsx` calls `router.push('/dashboard')` after auto-login (or `/login` on failure).
- **Logout:** [`AuthProvider.tsx:98-108`](<../frontend/src/providers/AuthProvider.tsx>) calls `endSession()` and `setUser(null)` synchronously before awaiting `/auth/logout`, causing `RequireAuth` to immediately hide protected content and redirect to `/login?next=...`. `DashboardPage` also keys React Query caches on `userId`.
- **No redirect loops:** `/` is public, `/dashboard` is protected, and `safeNextPath` refuses `/login` and `/register`.

---

## 5. Files Changed and Reasons

| File | Action | Reason |
|------|--------|--------|
| `frontend/src/app/(dashboard)/page.tsx` | Deleted (unstaged) | Removed duplicate `/` route stub (`DashboardRootRedirect`) that collided with `frontend/src/app/page.tsx`. |
| [`frontend/src/root-route-collision.test.ts`](<../frontend/src/root-route-collision.test.ts>) | Created | Regression tests for route uniqueness, `/` and `/dashboard` ownership, auth/logout boundaries, navigation, and loop prevention. |
| `AUDIT/PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md` | Created | Slice 2 audit report. |

*(Stale `.next/types` was regenerated via `next typegen` so `tsc --noEmit` reflects the deleted file; `.next/` is gitignored.)*

---

## 6. Tests Added

[`frontend/src/root-route-collision.test.ts`](<../frontend/src/root-route-collision.test.ts>) (9 tests):
- Zero duplicate URL paths across all `app/**/page.tsx` files after stripping route groups.
- `app/(dashboard)/page.tsx` does not exist.
- `/` maps exclusively to `app/page.tsx` (`RootLandingPage`, no `redirect()`).
- `/dashboard` maps exclusively to `app/(dashboard)/dashboard/page.tsx` (`DashboardPage`).
- `/` is public; `/dashboard` is protected and builds `/login?next=%2Fdashboard`.
- `(dashboard)/layout.tsx` → `AppShell` → `RequireAuth` hides protected children until authenticated and replaces to login.
- Login/register redirect behavior and `safeNextPath` loop prevention (`/login`, `/register` refused).
- Synchronous `endSession()` + `setUser(null)` in `AuthProvider.logout()` and `userId`-scoped query keys in `DashboardPage`.
- Navigation (`primaryNavSections`, `MOBILE_NAV_ITEMS`, `mobileNavItems`, `LandingHeader`) points to canonical `/` and `/dashboard`.

---

## 7. Exact Validation Commands and Results

| Command | Result |
|---------|--------|
| `pnpm --filter @safarai/frontend exec vitest run src/root-route-collision.test.ts src/lib/auth-routes.test.ts src/app-shell.test.ts src/phase10-public.test.ts src/phase9-account.test.ts src/lib/dashboard.test.ts --minWorkers=1 --maxWorkers=1` | **Passed:** 6 test files, 153 tests passed (0 failed) |
| `pnpm --filter @safarai/frontend exec next typegen` | **Passed:** `✓ Types generated successfully` (exit 0) |
| `pnpm --filter @safarai/frontend typecheck` (`tsc --noEmit`) | **Passed:** exit 0 |
| `pnpm --filter @safarai/frontend lint` (`eslint src --ext .ts,.tsx`) | **Passed:** exit 0 (0 errors, 1 pre-existing warning in `CorridorPlacesCard.tsx:226`) |

---

## 8. Validation Not Run and Why

- **`pnpm --filter @safarai/frontend build` (`next build`) and browser/Playwright E2E:** **NOT RUN** due to the ~1.5 GB free RAM machine constraint (full Next.js production bundling and headless browser tests risk destabilizing the host). Route uniqueness and generated Next.js route types were verified instead via `next typegen` + `tsc --noEmit` + Vitest route-tree tests.

---

## 9. Remaining Risks

- **Runtime Next.js production build & live browser rendering** remain unverified until `next build` and E2E tests are executed on a higher-RAM machine.
- **Frontend unit tests in Vitest** run in `environment: 'node'` using static source guards and pure logic tests rather than mounted React component rendering.

---

## 10. Final Git Baseline

- **Branch:** `feat/ui-foundation`
- **HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`
- **Staged:** `0`
- **Modified:** `72` (unchanged)
- **Deleted:** `20` (+1: `frontend/src/app/(dashboard)/page.tsx`)
- **Untracked:** `169` (+2: `frontend/src/root-route-collision.test.ts`, `AUDIT/PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md`)
- **Total:** `261`

---

## Final Verdict

`GO — root routing correction verified`
