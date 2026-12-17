# Hindsight Integration (`@vectorize-io/hindsight-client`)

DataTrace AI treats organizational memory as a first-class architectural layer through the `MemoryProvider` interface (`server/memory/base.ts`) with two implementations:

1. **`HindsightMemory` (`server/memory/hindsightMemory.ts`)**: Connects to Hindsight using the official `@vectorize-io/hindsight-client` SDK.
2. **`LocalMemory` (`server/memory/localMemory.ts`)**: Offline SQLite + hybrid token/bigram/structural similarity fallback so demos never fail when `HINDSIGHT_BASE_URL` or `HINDSIGHT_API_KEY` is absent.

## Official SDK Operations Used

- **Bank Provisioning (`client.createBank`)**: Configures `novacart-datatrace` with a domain-specific `reflectMission` and `retainMission` focused on schema/API diffs, failure modes, and resolutions.
- **Retain (`client.retain` / `client.retainBatch`)**: Stores structured narrative incident facts plus metadata (`incident_id`, `incident_number`, `source_system`, `field_or_column`, `change_type`, `failure_mode`, `worked`) and tags (`[source_system, change_type, 'worked' | 'failed']`).
- **Recall (`client.recall`)**: Queries the memory bank with `budget: 'mid'`, `maxTokens: 2048`, and `includeEntities: true`, surfacing similarity scores (`scores.final`) and entity-linked facts.
- **Reflect (`client.reflect`)**: Synthesizes recalled facts and anti-patterns into actionable context with `includeFacts: true`.

## Switching Backends

Set in `.env`:
```env
MEMORY_BACKEND=hindsight
HINDSIGHT_BASE_URL=http://localhost:8888
HINDSIGHT_API_KEY=your-key
HINDSIGHT_BANK_ID=novacart-datatrace
```
Or keep `MEMORY_BACKEND=local` for zero-dependency offline execution. The active backend is displayed in the sidebar, top header bar, and `GET /api/health`.
