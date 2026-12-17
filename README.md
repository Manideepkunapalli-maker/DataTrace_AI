# DataTrace AI

> **The Agent That Remembers the Hidden Consequences of Data Changes.**

Modern companies run hundreds of interconnected databases, APIs, and pipelines. When a single field changes (`customer_id` from integer to string, or `amount` from integer cents to decimal string), one downstream service crashes, another silently produces wrong revenue numbers, and a third silently drops ETL rows.

**DataTrace AI** gives engineering organizations long-term memory. It detects a schema or API diff, recalls similar historical incidents and anti-patterns from **Hindsight (by Vectorize)**, traces downstream blast radius across the dependency graph, recommends an incident-cited migration plan, and learns from real production outcomes.

---

## Architecture

```mermaid
flowchart LR
  Input[Schema / API / Pipeline Diff] --> Detect[1. DETECT\nClassify Change & Field]
  Detect --> Recall[2. RECALL\nHindsight / LocalMemory]
  Recall --> Analyze[3. ANALYZE\nDependency Graph + Gemini]
  Analyze --> Recommend[4. RECOMMEND\nCited Migration Plan]
  Recommend --> Outcome[5. LEARN\nReport Real Outcome]
  Outcome -->|retain| Recall
```

- **5-Step Agent Loop**: Detect (`server/agent/detector.ts`) → Recall (`server/agent/recaller.ts`) → Analyze (`server/agent/analyzer.ts`) → Recommend (`server/agent/recommender.ts`) → Learn (`server/agent/learner.ts`).
- **Memory Layer**: `MemoryProvider` interface (`server/memory/base.ts`) with real `@vectorize-io/hindsight-client` (`HindsightMemory` calling `createBank`, `retain`, `recall`, `reflect`) and an offline SQLite hybrid-similarity fallback (`LocalMemory`).
- **Reasoning**: Google Gemini Interactions API (`gemini-4-hydrogen` structured JSON output) with a deterministic rule-based fallback (`server/llm/fallbackRules.ts`) so the app works reliably with or without an API key.
- **NovaCart Domain Seed**: 15 interconnected systems (`customers_db`, `orders_db`, `analytics_warehouse`, `customer-api`, `orders-api`, `payments-api`, `kafka-orders-stream`, `nightly-etl`, `billing-service`, `order-service`, `recommendation-service`, `crm-sync-job`, `fraud-detector`, `notification-service`, `reporting-dashboard`) and 10 historical incidents including failed anti-patterns.

---

## Quick Start (< 5 Minutes)

### 1. Install & Run Locally
```bash
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:3000`. By default, `MEMORY_BACKEND=local` runs zero-config with SQLite (`./data/datatrace.db`).

### 2. Enable Hindsight (Optional)
```bash
# Start local Hindsight server or point to Hindsight Cloud
MEMORY_BACKEND=hindsight
HINDSIGHT_BASE_URL=http://localhost:8888
HINDSIGHT_API_KEY=your-key
HINDSIGHT_BANK_ID=novacart-datatrace
```
Or run via Docker Compose:
```bash
docker compose --profile hindsight up --build
```

### 3. Run Tests & Checks
```bash
npm run lint
npm run build
npm test
npx tsx --test server/tests/agent.test.ts src/utils/graphMap.test.ts
```

---

## API Reference

- `POST /api/changes/analyze` — Run Detect → Recall → Analyze → Recommend on a change diff
- `GET /api/graph` — Return NovaCart dependency graph nodes and edges
- `GET /api/memory` — List and search remembered incidents (`q`, `change_type`, `service`, `worked`)
- `POST /api/memory/reflect` — Synthesize cross-incident lessons via Hindsight `reflect()`
- `POST /api/outcomes` — Record a real post-rollout outcome (Learn step)
- `POST /api/demo/reset` — Reset demo memory (`cold_start` or `seed`)
- `POST /api/demo/scenario/1` & `POST /api/demo/scenario/2` — Run guided two-scenario demo & side-by-side comparison
- `GET /api/dashboard` — Return dashboard KPIs, confidence trend, and recent analyses
- `GET /api/health` — Return active memory backend, Hindsight status, and LLM status

---

## Judging Criteria Mapping

| Criterion | Weight | How DataTrace AI Delivers |
| --- | --- | --- |
| **Innovation** | 30% | Turns static dependency graphs into an organizational learning loop that catches silent wrong results and silent ETL drops before merge. |
| **Hindsight Integration** | 25% | First-class `HindsightMemory` using `@vectorize-io/hindsight-client` (`createBank`, `retain`, `recall`, `reflect`) + resilient `LocalMemory` fallback and visible "Memory Used" citations. |
| **Technical Execution** | 20% | Typed Zod contracts, BFS multi-hop graph propagation, Gemini structured JSON synthesis, SQLite persistence, and automated unit + E2E tests. |
| **UX & Design** | 15% | Editorial burgundy, dark forest green, and warm cream palette; Deep Forest React Flow Impact Map with animated data-flow particles, hover lineage tracing, minimap, and clickable neighbor inspector; guided 2-scenario Demo Mode with side-by-side comparison. |
| **Real-World Impact** | 10% | Models NovaCart's real production architecture (`customers_db.customer_id`, API versioning, ETL compatibility views, Avro schema migration, and anti-pattern warnings). |

---

## Documentation
- [Architecture Overview](docs/architecture.md)
- [Hindsight Usage Guide](docs/hindsight-usage.md)
- [3-Minute Demo Script](docs/demo-script.md)
- [Design System](docs/design-system.md)
- [10-Pass Verification Log](docs/verification-log.md)

## License
[MIT](LICENSE)
