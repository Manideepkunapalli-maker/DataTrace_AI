import { describe, expect, it } from 'vitest';
import {
  AnalyzeChangeRequestSchema,
  ReportOutcomeRequestSchema,
} from '../../shared/types';
import { detectChange } from '../../server/agent/detector';
import { DependencyGraph } from '../../server/graph/dependencyGraph';

describe('DataTrace AI schemas and pure domain logic', () => {
  it('validates AnalyzeChangeRequestSchema and rejects empty diffs', () => {
    const valid = AnalyzeChangeRequestSchema.safeParse({
      source_system: 'orders-api',
      change_diff: '- "amount": 4999\n+ "amount": "49.99"',
    });
    expect(valid.success).toBe(true);

    const invalid = AnalyzeChangeRequestSchema.safeParse({
      source_system: 'orders-api',
      change_diff: 'hi',
    });
    expect(invalid.success).toBe(false);
  });

  it('validates ReportOutcomeRequestSchema requires at least one affected service', () => {
    const invalid = ReportOutcomeRequestSchema.safeParse({
      change_description: 'orders-api amount changed',
      change_type: 'api_field_change',
      source_system: 'orders-api',
      field_or_column: 'amount',
      actually_affected_services: [],
      actual_failure_mode: 'crash',
      fix_attempted: 'Versioned API',
      worked: true,
      time_to_resolve_minutes: 90,
      lessons_learned: 'Always version monetary fields.',
    });
    expect(invalid.success).toBe(false);
  });

  it('traces multi-hop propagation from orders_db to reporting-dashboard', () => {
    const graph = new DependencyGraph();
    const impacts = graph.findDownstreamImpacts('orders_db', 'order_total', 'column_type_change');
    const dashboard = impacts.find((i) => i.node.id === 'reporting-dashboard');
    expect(dashboard).toBeDefined();
    expect(dashboard?.hopDistance).toBeGreaterThanOrEqual(2);
  });

  it('extracts column names from SQL ALTER statements', () => {
    const detected = detectChange({
      source_system: 'customers_db',
      change_diff: 'ALTER TABLE customers ALTER COLUMN customer_id TYPE VARCHAR(36);',
    });
    expect(detected.field_or_column).toBe('customer_id');
    expect(detected.classification).toBe('column_type_change');
  });
});
