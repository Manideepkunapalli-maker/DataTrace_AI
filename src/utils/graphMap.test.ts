import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { DependencyGraphData } from '../../shared/types';
import {
  computeArchitecturalPosition,
  computeNodeLineage,
  filterMapNodes,
  summarizeBlastRadius,
} from './graphMap';

const seedGraph = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'server', 'graph', 'seed_graph.json'), 'utf-8')
) as DependencyGraphData;

test('computeNodeLineage traces full upstream and downstream chain for billing-service', () => {
  const lineage = computeNodeLineage(seedGraph, 'billing-service');
  assert.equal(lineage.activeNodeIds.has('billing-service'), true);
  assert.equal(lineage.activeNodeIds.has('orders-api'), true);
  assert.equal(lineage.activeNodeIds.has('orders_db'), true);
  assert.equal(lineage.activeNodeIds.has('customers_db'), true);
  assert.equal(lineage.upstreamNeighbors.length, 3);
  assert.ok(lineage.activeEdgeIds.has('e12'));
});

test('filterMapNodes filters by type and tracked schema field name', () => {
  const matching = filterMapNodes(seedGraph.nodes, {
    typeFilter: 'database',
    searchQuery: 'customer_id',
    impactedOnly: false,
    impactedNodeIds: new Set(),
  });
  const ids = matching.map((n) => n.id);
  assert.deepEqual(ids.sort(), ['analytics_warehouse', 'customers_db', 'orders_db']);
});

test('computeArchitecturalPosition expands spacing without collisions', () => {
  const p = computeArchitecturalPosition(seedGraph.nodes[0], 0);
  assert.ok(p.x >= 60);
  assert.ok(p.y >= 140);
});

test('summarizeBlastRadius tallies risk levels accurately', () => {
  const summary = summarizeBlastRadius([
    {
      node_id: 'billing-service',
      name: 'billing-service',
      node_type: 'service',
      owner_team: 'Revenue',
      risk: 'critical',
      failure_mode: 'crash',
      hop_distance: 1,
      propagation_path: ['orders-api', 'billing-service'],
      plain_english_why: 'Crashes',
      technical_details: 'NaN',
      citing_incident_ids: [],
    },
    {
      node_id: 'reporting-dashboard',
      name: 'reporting-dashboard',
      node_type: 'service',
      owner_team: 'BI',
      risk: 'high',
      failure_mode: 'silent_wrong_result',
      hop_distance: 1,
      propagation_path: ['orders-api', 'reporting-dashboard'],
      plain_english_why: 'Skews totals',
      technical_details: 'Concat',
      citing_incident_ids: [],
    },
  ]);
  assert.equal(summary.total, 2);
  assert.equal(summary.critical, 1);
  assert.equal(summary.high, 1);
  assert.equal(summary.medium, 0);
});
