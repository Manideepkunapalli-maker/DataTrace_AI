# DataTrace AI Architecture

## Runtime Note
Because the hosted sandbox provides Node.js 22 without Python `pip` / FastAPI, DataTrace AI runs as a unified TypeScript full-stack application (`server.ts` Express API + Vite/React SPA on port 3000) using native `node:sqlite`, Zod v4 schema validation, `@google/genai` Interactions API, and `@vectorize-io/hindsight-client`.

## 5-Step Agent Pipeline

1. **DETECT (`server/agent/detector.ts`)**: Parses SQL migrations, JSON API diffs, or plain-English descriptions. Extracts `field_or_column` and classifies into one of six categories (`column_type_change`, `column_rename_or_drop`, `api_field_change`, `enum_change`, `nullability_change`, `pipeline_schedule_or_format_change`).
2. **RECALL (`server/agent/recaller.ts`)**: Queries the active `MemoryProvider` (`HindsightMemory` via `@vectorize-io/hindsight-client` or `LocalMemory` via SQLite + hybrid token/bigram/structural scoring) using `recall()` and `reflect()`.
3. **ANALYZE (`server/agent/analyzer.ts`)**: Runs multi-hop BFS downstream traversal over the NovaCart dependency graph (`server/graph/dependencyGraph.ts`), overlays recalled historical failure modes (`crash`, `silent_wrong_result`, `silent_drop`), and synthesizes plain-English + technical risk assessments via Gemini `gemini-4-hydrogen` (`server/llm/geminiClient.ts`) or deterministic fallback (`server/llm/fallbackRules.ts`).
4. **RECOMMEND (`server/agent/recommender.ts`)**: Produces ordered preventive migration steps citing specific historical incidents (`Based on incident #N`), anti-pattern warnings from `worked: false` records, safe rollout order, contract tests, and a rollback plan.
5. **LEARN (`server/agent/learner.ts`)**: Persists real post-rollout outcomes (`actually_affected_services`, `actual_failure_mode`, `fix_attempted`, `worked`, `time_to_resolve_minutes`, `lessons_learned`) via `MemoryProvider.retain()`.

## Data & Storage

- `server/graph/seed_graph.json`: 15 NovaCart nodes across databases, APIs, pipelines, and services with 23 typed edges (`reads_from`, `writes_to`, `calls`, `consumes`).
- `server/seed/seed_history.json`: 10 realistic NovaCart incidents covering monetary API type changes, column renames, weekend big-bang anti-pattern rollbacks, nullability relaxation, enum additions, UTC timezone skew, and JSON-to-Avro serialization shifts.
- `server/db/sqlite.ts`: Native `node:sqlite` (`DatabaseSync`) storing `incidents` and `analyses`.
