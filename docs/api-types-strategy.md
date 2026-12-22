# API type generation strategy (ADR-015)

How `src/types/api.ts` stays in sync with the backend's Pydantic schemas —
and when that changes.

## Current approach: hand-mirror

API types are **hand-written interfaces** in `src/types/api.ts` that mirror
the backend payloads (`pradyumna-001/FinAgent`: `app/schemas/` and
`app/api/routes/`). Typed service functions live in `src/api/`.

- **Responsibility:** whoever changes a backend payload updates the mirror
  and the fixtures in `src/api/contract.test.ts` in the same change window.
  The contract tests type-check fixtures against the interfaces, so a stale
  mirror fails at compile time instead of at runtime.
- **Setup cost:** zero tooling, no codegen dependency, types read exactly
  like the payloads they describe. The cost is discipline: the mirror is
  only as fresh as the last person who touched it.

## Migration triggers

Switch to OpenAPI generation when **any** of these is hit. They are
measurable on purpose — "it feels painful" is not a trigger.

1. **3+ schema changes** require manual type updates in one sprint.
2. A **runtime bug** is caused by type drift (a field the frontend expected
   was missing or changed shape in production).
3. A **new developer** struggles with API discovery because the mirror does
   not cover the surface they need.
4. **5+ new endpoints** are added in one phase.

Review the triggers at each phase boundary; the review date is tracked in
ADR-015.

## Migration plan (exact commands)

The backend is FastAPI, so it already serves an OpenAPI document. When a
trigger fires:

```bash
npm install -D openapi-typescript
```

Add the generation script to `package.json`:

```json
{
  "scripts": {
    "generate:types": "openapi-typescript http://localhost:8000/openapi.json -o src/types/api.generated.ts"
  }
}
```

Then:

1. Run `npm run generate:types` once (backend running locally) and commit
   the generated file.
2. Re-export the generated component schemas from `src/types/api.ts` under
   the existing names, so service code does not change.
3. Make the build verify freshness:
   `npm run generate:types && tsc -b && vite build` — or, in CI, generate
   and fail on a dirty diff so drift cannot merge unnoticed.
4. Keep the contract tests; they now guard the generated types instead of
   the mirror.

Note: several backend routes return plain `dict` payloads (morning-note
list/detail, `/auth/me`), which OpenAPI describes loosely. Before migrating,
those routes need `response_model` declarations or the generated types will
be weaker than the current mirror.

## Exceptions: always hand-written

These never come from a generator, before or after the migration:

- **SSE event union** (`PipelineEvent` in `src/types/api.ts`) — stream
  payloads are not part of the OpenAPI document.
- **UI state types** (stores, `src/types/ui.ts`) — they describe the
  client, not the wire.
- **Component props** and **form types** (Zod schemas in `src/schemas/`) —
  form shape is a UX decision; it may validate stricter than the API.
- **UI-only helper types** such as `ConfidenceColor` and
  `StatusBadgeVariant` — presentation mappings derived from API values.

Protecting these exceptions is the point of writing the strategy down now:
the future generator replaces the mirror, not the client's own vocabulary.
