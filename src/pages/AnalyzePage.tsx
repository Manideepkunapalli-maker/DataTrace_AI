import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Brain,
  ChevronDown,
  ChevronUp,
  FileUp,
  Play,
  Sparkles,
} from 'lucide-react';
import type {
  AnalysisResult,
  ChangeType,
  DependencyGraphData,
  ReportOutcomeResponse,
} from '../../shared/types';
import { ImpactMap } from '../components/ImpactMap';
import { OutcomeModal } from '../components/OutcomeModal';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import {
  Badge,
  Button,
  Card,
  FailureModeBadge,
  RiskBadge,
  Skeleton,
  Stepper,
  type StepItem,
} from '../components/ui/Primitives';
import { api } from '../lib/api';

interface PresetExample {
  id: string;
  label: string;
  source_system: string;
  field_or_column: string;
  change_type_hint: ChangeType;
  diff: string;
}

const PRESETS: PresetExample[] = [
  {
    id: 'orders-api-amount',
    label: 'orders-api: amount int -> string',
    source_system: 'orders-api',
    field_or_column: 'amount',
    change_type_hint: 'api_field_change',
    diff: '- "amount": 4999 (integer cents)\n+ "amount": "49.99" (decimal string)',
  },
  {
    id: 'customers-db-id',
    label: 'customers_db: customer_id INT -> STRING',
    source_system: 'customers_db',
    field_or_column: 'customer_id',
    change_type_hint: 'column_type_change',
    diff: 'ALTER TABLE customers ALTER COLUMN customer_id TYPE VARCHAR(36);',
  },
  {
    id: 'customers-db-rename',
    label: 'customers_db: rename cust_tier -> tier',
    source_system: 'customers_db',
    field_or_column: 'loyalty_tier',
    change_type_hint: 'column_rename_or_drop',
    diff: 'ALTER TABLE customers RENAME COLUMN cust_tier TO loyalty_tier;',
  },
  {
    id: 'kafka-avro',
    label: 'kafka-orders-stream: JSON -> Avro',
    source_system: 'kafka-orders-stream',
    field_or_column: 'payload_format',
    change_type_hint: 'pipeline_schedule_or_format_change',
    diff: 'serialization.format: json -> avro (orders.events topic)',
  },
  {
    id: 'payments-enum',
    label: 'payments-api: add enum REFUND_PENDING',
    source_system: 'payments-api',
    field_or_column: 'payment_status',
    change_type_hint: 'enum_change',
    diff: 'enum PaymentStatus { AUTHORIZED, CAPTURED, REFUNDED, + REFUND_PENDING }',
  },
];

export function AnalyzePage({
  graphData,
  initialAnalysis,
  onAnalysisComplete,
  onToast,
}: {
  graphData: DependencyGraphData | null;
  initialAnalysis: AnalysisResult | null;
  onAnalysisComplete: (result: AnalysisResult) => void;
  onToast: (t: { tone: 'success' | 'error' | 'info' | 'memory'; title: string; description?: string }) => void;
}) {
  const [sourceSystem, setSourceSystem] = useState(
    initialAnalysis?.source_system ?? PRESETS[0].source_system
  );
  const [fieldOrColumn, setFieldOrColumn] = useState(
    initialAnalysis?.field_or_column ?? PRESETS[0].field_or_column
  );
  const [changeDiff, setChangeDiff] = useState(PRESETS[0].diff);
  const [changeTypeHint, setChangeTypeHint] = useState<ChangeType | 'auto'>('auto');
  const [running, setRunning] = useState(false);
  const [activePhase, setActivePhase] = useState<number>(-1);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(initialAnalysis);
  const [expandedTech, setExpandedTech] = useState<Record<string, boolean>>({});
  const [outcomeModalOpen, setOutcomeModalOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (initialAnalysis) {
      setResult(initialAnalysis);
      setSourceSystem(initialAnalysis.source_system);
      setFieldOrColumn(initialAnalysis.field_or_column);
    }
  }, [initialAnalysis?.analysis_id]);

  const applyPreset = (p: PresetExample) => {
    setSourceSystem(p.source_system);
    setFieldOrColumn(p.field_or_column);
    setChangeDiff(p.diff);
    setChangeTypeHint(p.change_type_hint);
    setError(null);
  };

  const handleFileImport = async (file: File) => {
    try {
      const text = await file.text();
      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (typeof parsed.source_system === 'string') setSourceSystem(parsed.source_system);
        if (typeof parsed.field_or_column === 'string') setFieldOrColumn(parsed.field_or_column);
        if (typeof parsed.change_diff === 'string') setChangeDiff(parsed.change_diff);
        else setChangeDiff(JSON.stringify(parsed, null, 2));
      } else {
        setChangeDiff(text);
      }
      onToast({ tone: 'info', title: `Loaded ${file.name}` });
    } catch {
      setError('Could not parse dropped file. Paste a SQL migration, JSON diff, or text description.');
    }
  };

  const runWithParams = async (sys: string, field: string, diff: string, hint: ChangeType | 'auto') => {
    setRunning(true);
    setError(null);
    setActivePhase(0);

    const timer1 = setTimeout(() => setActivePhase(1), 160);
    const timer2 = setTimeout(() => setActivePhase(2), 340);
    const timer3 = setTimeout(() => setActivePhase(3), 520);

    try {
      const res = await api.analyzeChange({
        source_system: sys,
        field_or_column: field.trim() || undefined,
        change_diff: diff,
        change_type_hint: hint === 'auto' ? undefined : hint,
      });
      setActivePhase(4);
      setResult(res);
      onAnalysisComplete(res);
      onToast({
        tone: res.recalled_incidents.length > 0 ? 'memory' : 'success',
        title: `Analysis complete (${Math.round(res.confidence_score * 100)}% confidence)`,
        description: res.memory_banner,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run impact analysis.');
      setActivePhase(-1);
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      setRunning(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (changeDiff.trim().length < 5) {
      setError('Please enter a change diff or description (at least 5 characters).');
      return;
    }
    await runWithParams(sourceSystem, fieldOrColumn, changeDiff, changeTypeHint);
  };

  const traceMap = new Map((result?.agent_trace ?? []).map((t) => [t.step, t]));

  const stepItems: StepItem[] = [
    {
      key: 'detect',
      label: 'Detect',
      description: result ? result.classification.replace(/_/g, ' ') : 'Classify schema or API diff',
      durationMs: traceMap.get('detect')?.duration_ms,
      status: running ? (activePhase === 0 ? 'active' : activePhase > 0 ? 'completed' : 'pending') : result ? 'completed' : 'pending',
    },
    {
      key: 'recall',
      label: 'Recall',
      description: result ? `${result.recalled_incidents.length} incident(s) recalled` : 'Query Hindsight memory',
      durationMs: traceMap.get('recall')?.duration_ms,
      status: running ? (activePhase === 1 ? 'active' : activePhase > 1 ? 'completed' : 'pending') : result ? 'completed' : 'pending',
    },
    {
      key: 'analyze',
      label: 'Analyze',
      description: result ? `${result.affected_systems.length} systems traced` : 'Traverse NovaCart graph',
      durationMs: traceMap.get('analyze')?.duration_ms,
      status: running ? (activePhase === 2 ? 'active' : activePhase > 2 ? 'completed' : 'pending') : result ? 'completed' : 'pending',
    },
    {
      key: 'recommend',
      label: 'Recommend',
      description: result ? `${result.recommendations.length} cited steps` : 'Build safe rollout plan',
      durationMs: traceMap.get('recommend')?.duration_ms,
      status: running ? (activePhase === 3 ? 'active' : activePhase > 3 ? 'completed' : 'pending') : result ? 'completed' : 'pending',
    },
    {
      key: 'learn',
      label: 'Learn',
      description: result?.outcome_recorded ? 'Outcome stored in memory' : 'Report production outcome',
      status: result?.outcome_recorded ? 'completed' : result ? 'skipped' : 'pending',
    },
  ];

  const handleOutcomeLearned = (resp: ReportOutcomeResponse) => {
    if (result) {
      setResult({ ...result, outcome_recorded: true });
    }
    onToast({
      tone: 'memory',
      title: 'Memory updated',
      description: resp.message,
    });
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#11241C]">
              New Change Impact Analysis
            </h1>
            <p className="text-xs text-[#52665C] mt-1">
              Paste a SQL migration, API response diff, or drag-and-drop a JSON schema file.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className="px-2.5 py-1 text-xs font-mono rounded-lg bg-[#EFE9DA] border border-[#CFC3AC] text-[#11241C] hover:border-[#7A1C33] hover:bg-[#F9EBEE] transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="source-system" className="block text-xs font-semibold text-[#11241C] mb-1.5">
                Source System
              </label>
              <select
                id="source-system"
                value={sourceSystem}
                onChange={(e) => setSourceSystem(e.target.value)}
                className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm font-mono text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
              >
                {(graphData?.nodes ?? []).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.id} ({n.type})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="field-column" className="block text-xs font-semibold text-[#11241C] mb-1.5">
                Field / Column Name
              </label>
              <input
                id="field-column"
                type="text"
                value={fieldOrColumn}
                onChange={(e) => setFieldOrColumn(e.target.value)}
                placeholder="e.g. customer_id, order_total, amount"
                className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm font-mono text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
              />
            </div>

            <div>
              <label htmlFor="change-type" className="block text-xs font-semibold text-[#11241C] mb-1.5">
                Change Type
              </label>
              <select
                id="change-type"
                value={changeTypeHint}
                onChange={(e) => setChangeTypeHint(e.target.value as ChangeType | 'auto')}
                className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
              >
                <option value="auto">Auto-detect from diff</option>
                <option value="api_field_change">API field change</option>
                <option value="column_type_change">Column type change</option>
                <option value="column_rename_or_drop">Column rename or drop</option>
                <option value="enum_change">Enum change</option>
                <option value="nullability_change">Nullability change</option>
                <option value="pipeline_schedule_or_format_change">Pipeline schedule or format</option>
              </select>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFileImport(file);
            }}
            className={`rounded-xl border transition-colors ${
              dragOver ? 'border-[#7A1C33] bg-[#F9EBEE]' : 'border-[#D6CCB6] bg-[#F7F3EA]'
            }`}
          >
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#E5DEC9]">
              <label htmlFor="change-diff" className="text-xs font-medium text-[#52665C]">
                Schema Diff / SQL Migration / API Payload Diff
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A1C33] hover:text-[#5C1224] cursor-pointer">
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload JSON / SQL</span>
                <input
                  type="file"
                  accept=".json,.sql,.txt,.yaml,.yml"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileImport(file);
                  }}
                />
              </label>
            </div>
            <textarea
              id="change-diff"
              rows={4}
              value={changeDiff}
              onChange={(e) => setChangeDiff(e.target.value)}
              placeholder='Paste diff here, e.g. ALTER TABLE customers ALTER COLUMN customer_id TYPE VARCHAR(36);'
              className="w-full bg-transparent px-3.5 py-3 text-sm font-mono text-[#11241C] focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#FBEAED] border border-[#E8B4BF] text-xs text-[#8E1733]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <Button type="submit" disabled={running} size="lg">
              <Play className="w-4 h-4" />
              {running ? 'Running 5-Step Agent Loop...' : 'Run Impact Analysis'}
            </Button>
          </div>
        </form>
      </Card>

      {/* 5-Step Pipeline Stepper */}
      <Stepper steps={stepItems} />

      {running && (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      )}

      {!running && result && (
        <div className="space-y-6">
          {/* Summary + Memory Used */}
          <Card className="p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#52665C]">
                  <span className="font-mono text-[#11241C] font-semibold">
                    {result.source_system}.{result.field_or_column}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{result.classification.replace(/_/g, ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {result.llm_provider === 'gemini' ? 'Gemini Structured Synthesis' : 'Deterministic Graph + Rules'}
                  </span>
                </div>
                <h2 className="font-display text-xl font-semibold text-[#11241C]">
                  {result.change_summary}
                </h2>
                <p className="text-xs text-[#52665C]">{result.confidence_explanation}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="px-3.5 py-2 rounded-lg bg-[#F7F3EA] border border-[#D6CCB6] text-right">
                  <p className="text-[11px] text-[#52665C]">Confidence</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#143D2E]">
                    {Math.round(result.confidence_score * 100)}%
                  </p>
                </div>
                <RiskBadge risk={result.overall_risk} />
                <Button variant="memory" onClick={() => setOutcomeModalOpen(true)}>
                  <Sparkles className="w-4 h-4" />
                  {result.outcome_recorded ? 'Outcome Recorded' : 'Report Outcome (Learn)'}
                </Button>
              </div>
            </div>

            {/* Hindsight Reflect Synthesis */}
            {result.reflection_synthesis && (
              <div className="rounded-xl border border-[#234D3C] bg-[#0F291F] text-[#F7F3EA] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#D9B166]">
                  <Brain className="w-4 h-4" aria-hidden="true" />
                  <span>Organizational Memory Synthesis (Reflect)</span>
                </div>
                <p className="text-sm text-[#F7F3EA]/95 leading-relaxed">
                  {result.reflection_synthesis}
                </p>
              </div>
            )}

            {/* Memory Used Section */}
            <div className="border-t border-[#E5DEC9] pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#143D2E]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#143D2E]">
                    Memory Used ({result.memory_backend === 'hindsight' ? 'HindsightMemory' : 'LocalMemory'})
                  </h3>
                </div>
                <span className="text-xs text-[#7A1C33] font-semibold">{result.memory_banner}</span>
              </div>

              {result.recalled_incidents.length === 0 ? (
                <div className="rounded-xl border border-[#D6CCB6] bg-[#F7F3EA] p-4 text-xs text-[#52665C]">
                  No similar past incidents found. Recommendations below rely strictly on NovaCart&apos;s structural dependency graph.
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 ${
                    result.recalled_incidents.length > 1 ? 'md:grid-cols-2' : ''
                  } gap-3`}
                >
                  {result.recalled_incidents.map((mem) => (
                    <div
                      key={mem.incident.id}
                      className="rounded-xl border border-[#B6D1C2] bg-[#E8F1EC] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F291F]">
                          Incident #{mem.incident.incident_number}: {mem.incident.title}
                        </span>
                        <Badge tone="memory">
                          <span className="font-mono tabular-nums">
                            {Math.round(mem.similarity_score * 100)}% match
                          </span>
                        </Badge>
                      </div>
                      <p className="text-xs text-[#143D2E] leading-relaxed font-medium">
                        {mem.reused_insight}
                      </p>
                      <p className="text-[11px] text-[#52665C]">
                        Affected: {mem.incident.affected_services.join(', ')} · Resolved in {mem.incident.time_to_resolve_minutes}m
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Interactive Impact Map */}
          {graphData && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[#11241C]">
                  Blast Radius Impact Map
                </h2>
                <span className="text-xs text-[#52665C]">
                  {result.affected_systems.length} downstream system(s) reached
                </span>
              </div>
              <ImpactMap
                graphData={graphData}
                sourceSystem={result.source_system}
                affectedSystems={result.affected_systems}
                recalledIncidents={result.recalled_incidents}
                onSimulateNode={(nodeId) => {
                  const defaultField = nodeId === 'customers_db' ? 'customer_id' : 'amount';
                  const defaultDiff = `Simulated schema or API update on ${nodeId}.${defaultField}`;
                  setSourceSystem(nodeId);
                  setFieldOrColumn(defaultField);
                  setChangeDiff(defaultDiff);
                  void runWithParams(nodeId, defaultField, defaultDiff, 'auto');
                }}
              />
            </div>
          )}

          {/* Recommendations */}
          <RecommendationsPanel
            recommendations={result.recommendations}
            testsToRun={result.tests_to_run}
            rollbackPlan={result.rollback_plan}
            rolloutOrder={result.rollout_order}
            analysis={result}
            onCopied={(msg) => onToast({ tone: 'success', title: msg })}
          />

          {/* Plain-English Affected Systems Breakdown */}
          <Card className="p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#11241C]">
                Affected Systems Breakdown
              </h2>
              <p className="text-xs text-[#52665C] mt-0.5">
                Every risk is explained in plain English first, with schema & path telemetry tucked under Technical details.
              </p>
            </div>
            <div className="divide-y divide-[#E5DEC9]">
              {result.affected_systems.map((sys) => {
                const isExpanded = Boolean(expandedTech[sys.node_id]);
                return (
                  <div key={sys.node_id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold text-[#11241C]">
                          {sys.name}
                        </span>
                        <span className="text-xs text-[#52665C]">
                          {sys.owner_team} · {sys.hop_distance} hop{sys.hop_distance > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FailureModeBadge mode={sys.failure_mode} />
                        <RiskBadge risk={sys.risk} />
                      </div>
                    </div>
                    <p className="text-sm text-[#11241C]/90 leading-relaxed">
                      {sys.plain_english_why}
                    </p>
                    <div>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedTech((prev) => ({ ...prev, [sys.node_id]: !prev[sys.node_id] }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A1C33] hover:text-[#5C1224] cursor-pointer"
                      >
                        <span>Technical details</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                      {isExpanded && (
                        <p className="mt-2 font-mono text-xs text-[#52665C] bg-[#F7F3EA] border border-[#DDD3BE] rounded-lg p-3">
                          {sys.technical_details}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      <OutcomeModal
        open={outcomeModalOpen}
        onClose={() => setOutcomeModalOpen(false)}
        analysis={result}
        onLearned={handleOutcomeLearned}
      />
    </div>
  );
}
