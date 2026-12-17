import React, { useState } from 'react';
import { GitFork, Play } from 'lucide-react';
import type { AnalysisResult, DependencyGraphData } from '../../shared/types';
import { ImpactMap } from '../components/ImpactMap';
import { Button, Card, Skeleton } from '../components/ui/Primitives';

const QUICK_SCENARIOS = [
  { label: 'customers_db · customer_id', source: 'customers_db', field: 'customer_id' },
  { label: 'orders-api · order_total', source: 'orders-api', field: 'order_total' },
  { label: 'kafka-orders-stream · payload_format', source: 'kafka-orders-stream', field: 'payload_format' },
];

export function ImpactMapPage({
  graphData,
  latestAnalysis,
  loading,
  onRunQuickTrace,
}: {
  graphData: DependencyGraphData | null;
  latestAnalysis: AnalysisResult | null;
  loading: boolean;
  onRunQuickTrace: (sourceSystem: string, field: string) => void;
}) {
  const [focusSource, setFocusSource] = useState<string>(
    latestAnalysis?.source_system ?? 'customers_db'
  );

  if (loading || !graphData) {
    return <Skeleton className="h-[640px] w-full" />;
  }

  return (
    <div className="space-y-5">
      <Card tone="forest" className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D9B166]">
              <GitFork className="w-4 h-4" aria-hidden="true" />
              <span>NovaCart Live Dependency Topology</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#F7F3EA]/80 tabular-nums">
                {graphData.nodes.length} systems · {graphData.edges.length} data contracts
              </span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#F7F3EA]">
              Dependency &amp; Blast Radius Map
            </h1>
            <p className="text-xs text-[#D6DDD6] max-w-2xl">
              {latestAnalysis
                ? `Tracing blast radius from ${latestAnalysis.source_system}.${latestAnalysis.field_or_column} (${latestAnalysis.affected_systems.length} downstream system(s) impacted). Hover any node to spotlight its lineage.`
                : 'Explore every NovaCart database, API, stream, and consumer. Hover or click any system to trace upstream sources and downstream impact.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <select
              id="map-source-select"
              aria-label="Select source system to trace"
              value={focusSource}
              onChange={(e) => setFocusSource(e.target.value)}
              className="bg-[#091A13] border border-[#285443] rounded-lg px-3 py-2 text-xs font-mono text-[#F7F3EA] focus:outline-none focus:border-[#D9B166]"
            >
              {graphData.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} ({n.type})
                </option>
              ))}
            </select>
            <Button
              size="md"
              variant="primary"
              onClick={() =>
                onRunQuickTrace(
                  focusSource,
                  focusSource === 'customers_db' ? 'customer_id' : 'amount'
                )
              }
            >
              <Play className="w-3.5 h-3.5" />
              Simulate Change
            </Button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#234D3C] flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-[#9CB2A7] mr-1">
            Quick blast-radius presets:
          </span>
          {QUICK_SCENARIOS.map((preset) => (
            <button
              key={preset.source}
              type="button"
              onClick={() => {
                setFocusSource(preset.source);
                onRunQuickTrace(preset.source, preset.field);
              }}
              className="px-2.5 py-1 rounded-md text-xs font-mono bg-[#163A2C] border border-[#285443] text-[#F7F3EA] hover:border-[#D9B166] transition-colors cursor-pointer whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </Card>

      <ImpactMap
        graphData={graphData}
        sourceSystem={latestAnalysis?.source_system}
        affectedSystems={latestAnalysis?.affected_systems ?? []}
        recalledIncidents={latestAnalysis?.recalled_incidents ?? []}
        heightClass="h-[600px]"
        onSimulateNode={(nodeId) => {
          setFocusSource(nodeId);
          onRunQuickTrace(nodeId, nodeId === 'customers_db' ? 'customer_id' : 'amount');
        }}
      />
    </div>
  );
}
