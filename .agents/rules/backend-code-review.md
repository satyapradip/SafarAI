# SafarAI — Backend Architecture, Code Review & Verification Standard

This standard governs all backend engineering, REST API design, domain logic, database operations, and verification workflows across the SafarAI project.

---

## 1. The Mandatory 2x+ Verification Protocol

Before any backend code, route, service, or API change is considered complete, it **MUST be verified at least two (2) separate times** through distinct verification gates:

### Gate 1: Static Type & Schema Verification
* **TypeScript Compilation:** Run `tsc --noEmit` on the package. The build must pass cleanly with **zero type errors and zero unused variable/import warnings** (`noUnusedLocals`, `noUnusedParameters`).
* **Zod Schema Integrity:** Every new or updated API request body, query parameter, or route parameter must have an accompanying strict Zod schema in `@safarai/types` that parses and validates payloads before touching services.

### Gate 2: Automated Runtime & Integration Test Verification
* **Test Suite Execution:** Execute Vitest test suites (`vitest run`). All existing and newly introduced tests must pass with 100% green status.
* **Supertest API Coverage:** Every API endpoint must have automated integration tests verifying:
  1. **Success Scenario (200 / 201):** Valid payload returns `{ success: true, data: ... }` with expected response schema.
  2. **Validation Failure (400):** Invalid or missing fields return `{ success: false, error: { code: 'VALIDATION_ERROR', message, details } }`.
  3. **Authentication Failure (401):** Unauthenticated requests to protected endpoints return `{ success: false, error: { code: 'UNAUTHORIZED' } }`.
  4. **Authorization Failure (403):** Role mismatch returns `{ success: false, error: { code: 'FORBIDDEN' } }`.
  5. **Resource Missing (404):** Nonexistent IDs return `{ success: false, error: { code: 'NOT_FOUND' } }`.

### Gate 3: Live Endpoint & Edge-Case Inspection
* Controllers must never crash or bubble unhandled errors to the top-level process.
* Replay attacks, negative distances, invalid coordinates, expired tokens, and database downtime must degrade gracefully (fallback in-memory caching or clean HTTP errors, never unhandled promise rejections).

---

## 2. API Hygiene & Error Architecture Standards

### Standardized Response Envelope
All Express route controllers must respond using the unified `ApiResponse<T>` or `ApiErrorResponse` schemas:
```ts
// Success (200, 201)
res.status(200).json({
  success: true,
  data: result,
});

// Error (400, 401, 403, 404, 409, 500)
// Handled automatically via errorHandler middleware
```

### Typed Application Errors (Zero Generic Error Throws)
* **STRICT BAN:** Never throw plain `new Error(...)` in business services or controllers for user/client errors.
* Always import and throw specific subclasses from `src/middleware/error.middleware.ts`:
  * `NotFoundError(resource, id?)` -> HTTP 404
  * `BadRequestError(message, details?)` -> HTTP 400
  * `UnauthorizedError(message?)` -> HTTP 401
  * `ForbiddenError(message?)` -> HTTP 403
  * `ConflictError(message)` -> HTTP 409

### Safe Authentication & User ID Extraction
* Never use `(req as any).user.id`. The JWT specification and `TokenPayload` store user identity in `sub` (subject).
* In protected controllers:
  ```ts
  if (!req.user) {
    throw new UnauthorizedError();
  }
  const userId = req.user.sub;
  ```
* For optional authentication routes, gracefully handle `req.user?.sub` being undefined.

---

## 3. Zero Dead Code & Lean Codebase Standard

* **No Orphan Code:** Unused variables, unreachable code paths, dead functions, unreferenced mock utilities, and abandoned experimental code must be removed immediately.
* **No Graveyard Comments:** Never leave large blocks of commented-out code in source files. Version control (Git) retains historical changes.
* **Explicit Imports:** Avoid wildcard imports or unused imports. All module imports must point to concrete TypeScript source or ESM `.js` extensions as mandated by NodeNext resolution.

---

## 4. Resilience & Fallback Hierarchy

* **Database / Redis Decoupling:** Transient network issues or redis server restarts must not crash the API. In-memory fallback caches (e.g. `ResilientRedisClient`) and resilient routing fallbacks (e.g. `TopographicSynthesizer`) must keep core services operable.

> **Superseded in part (2026-10-07), per `DOCS/ARCHITECTURE.md` §7, §33 and `DOCS/RULES.md`:** failures must degrade to cache, stale-with-explicit-status or an explicit error. A fabricated or synthesized route, elevation, weather or station record must never be served as real data in production (`TopographicSynthesizer` output is not valid navigation). An in-memory Redis fallback is acceptable only in development, because per-process state breaks token-replay protection and coordination across replicas.
* **Atomic Database Operations:** State mutations that involve concurrency (e.g. charging slot reservations, inventory decrements) must use `prisma.$transaction` to guarantee isolation and prevent double-booking.
