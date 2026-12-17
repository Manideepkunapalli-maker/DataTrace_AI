import test from 'node:test';
import assert from 'node:assert/strict';
import { DependencyGraph } from '../graph/dependencyGraph';
import { detectChange } from '../agent/detector';
import { LocalMemory } from '../memory/localMemory';
import { AgentOrchestrator } from '../agent/orchestrator';
import { recordOutcome } from '../agent/learner';
import { closeDatabase } from '../db/sqlite';

test('NovaCart dependency graph traces customers_db.customer_id to all 6 required consumers', () => {
  const graph = new DependencyGraph();
  const impacts = graph.findDownstreamImpacts('customers_db', 'customer_id', 'column_type_change');
  const impactedIds = new Set(impacts.map((i) => i.node.id));

  for (const required of [
    'customer-api',
    'billing-service',
    'crm-sync-job',
    'recommendation-service',
    'nightly-etl',
    'fraud-detector',
  ]) {
    assert.equal(impactedIds.has(required), true, `Expected ${required} to be impacted`);
  }
});

test('Detector classifies all 6 change categories accurately', () => {
  assert.equal(
    detectChange({
      source_system: 'customers_db',
      change_diff: 'ALTER TABLE customers RENAME COLUMN cust_tier TO loyalty_tier;',
    }).classification,
    'column_rename_or_drop'
  );
  assert.equal(
    detectChange({
      source_system: 'customers_db',
      change_diff: 'ALTER TABLE customers ALTER COLUMN email DROP NOT NULL;',
    }).classification,
    'nullability_change'
  );
  assert.equal(
    detectChange({
      source_system: 'payments-api',
      change_diff: 'Added new enum value REFUND_PENDING to payment_status.',
    }).classification,
    'enum_change'
  );
  assert.equal(
    detectChange({
      source_system: 'kafka-orders-stream',
      change_diff: 'Switched serialization format from JSON to Avro.',
    }).classification,
    'pipeline_schedule_or_format_change'
  );
  assert.equal(
    detectChange({
      source_system: 'orders_db',
      change_diff: 'ALTER TABLE orders ALTER COLUMN created_at TYPE TIMESTAMPTZ;',
    }).classification,
    'column_type_change'
  );
  assert.equal(
    detectChange({
      source_system: 'orders-api',
      change_diff: 'Response field order_total changed from number to string.',
    }).classification,
    'api_field_change'
  );
});

test('Two-scenario end-to-end demo: Scenario 2 outperforms cold-start Scenario 1 after LEARN step', async () => {
  process.env.SQLITE_DB_PATH = ':memory:';
  // Ensure deterministic fallback during unit test
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';

  try {
    const graph = new DependencyGraph();
    const memory = new LocalMemory();
    await memory.resetToSeed();
    const orchestrator = new AgentOrchestrator(graph, memory, memory);

    // Clear relevant monetary API memories -> cold start
    const removed = await memory.clearDemoRelevantMemories();
    assert.ok(removed >= 1, 'Expected seed inc-001 to be cleared for cold start');

    // Scenario 1: Cold start
    const s1 = await orchestrator.runAnalysis({
      title: 'orders-api order_total number to string',
      source_system: 'orders-api',
      field_or_column: 'order_total',
      change_type_hint: 'api_field_change',
      change_diff: '- "order_total": 4999\n+ "order_total": "49.99"',
    });

    assert.equal(s1.recalled_incidents.length, 0, 'Cold start must have zero recalled incidents');
    assert.equal(s1.memory_banner, 'No similar past incidents found.');
    assert.ok(s1.confidence_score <= 0.62, `Cold start confidence should be low, got ${s1.confidence_score}`);

    // LEARN step: User reports actual outcome
    const learned = await recordOutcome(memory, memory, {
      analysis_id: s1.analysis_id,
      change_description: 'orders-api changed order_total from integer cents to formatted decimal string',
      change_type: 'api_field_change',
      source_system: 'orders-api',
      field_or_column: 'order_total',
      actually_affected_services: ['billing-service', 'reporting-dashboard'],
      actual_failure_mode: 'crash',
      fix_attempted: 'Shipped versioned API (/v1 and /v2 side-by-side) with contract tests and a 2-week deprecation window.',
      worked: true,
      time_to_resolve_minutes: 165,
      lessons_learned: 'Numeric-to-string monetary changes crash billing-service and silently skew reporting-dashboard totals.',
    });

    assert.ok(learned.incident.incident_number >= 2);

    // Scenario 2: Experienced agent on payments-api.amount int -> string
    const s2 = await orchestrator.runAnalysis({
      title: 'payments-api amount int to string',
      source_system: 'payments-api',
      field_or_column: 'amount',
      change_type_hint: 'api_field_change',
      change_diff: '- "amount": 12950 (int)\n+ "amount": "129.50" (string)',
    });

    assert.ok(s2.recalled_incidents.length >= 1, 'Scenario 2 must recall the learned incident');
    assert.ok(
      s2.confidence_score > s1.confidence_score + 0.2,
      `Scenario 2 confidence (${s2.confidence_score}) must clearly exceed Scenario 1 (${s1.confidence_score})`
    );
    assert.ok(
      s2.recommendations.some((r) => r.citing_incident_number === learned.incident.incident_number),
      'Scenario 2 recommendations must cite the learned incident'
    );
  } finally {
    process.env.GEMINI_API_KEY = prevGeminiKey;
    closeDatabase();
  }
});

test('LocalMemory free-form recall and reflect synthesizes relevant historical precedents', async () => {
  process.env.SQLITE_DB_PATH = ':memory:';
  try {
    const memory = new LocalMemory();
    await memory.resetToSeed();

    const query = {
      queryText: 'What breaks when customer_id changes type across NovaCart?',
      sourceSystem: '',
      fieldOrColumn: 'customer_id',
      changeType: 'any' as const,
      limit: 4,
    };
    const recalled = await memory.recall(query);
    assert.ok(recalled.length >= 1, 'Free-form query should recall customer_id incidents');

    const reflected = await memory.reflect(query, recalled);
    assert.equal(reflected.backend, 'local');
    assert.ok(reflected.synthesis.length > 20, 'Reflect must synthesize guidance from recalled incidents');
    assert.ok(reflected.usedIncidentIds.length >= 1);

    const emptyReflect = await memory.reflect(
      {
        queryText: 'completely unrelated nonexistent topic xyzzy',
        sourceSystem: '',
        fieldOrColumn: '',
        changeType: 'api_field_change',
      },
      []
    );
    assert.ok(!emptyReflect.synthesis.includes('. ('), 'Empty reflect target should not render stray dot');
  } finally {
    closeDatabase();
  }
});

