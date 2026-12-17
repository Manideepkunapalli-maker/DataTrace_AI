import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { AnalysisResult, DependencyGraphData, ReportOutcomeResponse } from '../../shared/types';
import { ImpactMap } from '../components/ImpactMap';
import { OutcomeModal } from '../components/OutcomeModal';
import { RecommendationsPanel } from '../components/RecommendationsPanel';
import { Badge, Button, Card, RiskBadge } from '../components/ui/Primitives';
import { api } from '../lib/api';

interface ComparisonData {
  without_memory: {
    confidence_pct: number;
    recalled_count: number;
    high_or_critical_count: number;
    top_recommendation: string;
    strategy_specificity: string;
    time_to_insight_label: string;
  };
  with_memory: {
    confidence_pct: number;
    recalled_count: number;
    high_or_critical_count: number;
    top_recommendation: string;
    strategy_specificity: string;
    time_to_insight_label: string;
  };
}

export function DemoModePage({
  graphData,
  onToast,
  onDemoUpdated,
}: {
  graphData: DependencyGraphData | null;
  onToast: (t: { tone: 'success' | 'error' | 'info' | 'memory'; title: string; description?: string }) => void;
  onDemoUpdated: () => void;
}) {
  const [scenario1, setScenario1] = useState<AnalysisResult | null>(null);
  const [scenario2, setScenario2] = useState<AnalysisResult | null>(null);
  const [comparison, setComparison] = useState<ComparisonData | null>(null);
  const [outcomeRecorded, setOutcomeRecorded] = useState(false);
  const [busyStep, setBusyStep] = useState<'reset' | 's1' | 's2' | null>(null);
  const [outcomeModalOpen, setOutcomeModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<'s1' | 's2'>('s1');

  const handleReset = async () => {
    setBusyStep('reset');
    try {
      const res = await api.resetDemo('cold_start');
      setScenario1(null);
      setScenario2(null);
      setComparison(null);
      setOutcomeRecorded(false);
      setActiveView('s1');
      onDemoUpdated();
      onToast({
        tone: 'info',
        title: 'Demo memory reset to cold start',
        description: `Cleared ${res.removed_relevant_memories} relevant monetary API memory so Scenario 1 starts fresh.`,
      });
    } catch (err) {
      onToast({
        tone: 'error',
        title: 'Reset failed',
        description: err instanceof Error ? err.message : 'Unable to reset demo state.',
      });
    } finally {
      setBusyStep(null);
    }
  };

  const handleRunScenario1 = async () => {
    setBusyStep('s1');
    try {
      const res = await api.runDemoScenario1();
      setScenario1(res.analysis);
      setScenario2(null);
      setComparison(null);
      setOutcomeRecorded(false);
      setActiveView('s1');
      onDemoUpdated();
      onToast({
        tone: 'info',
        title: 'Scenario 1 complete (Cold Start)',
        description: res.analysis.memory_banner,
      });
    } catch (err) {
      onToast({
        tone: 'error',
        title: 'Scenario 1 failed',
        description: err instanceof Error ? err.message : 'Error executing Scenario 1.',
      });
    } finally {
      setBusyStep(null);
    }
  };

  const handleRunScenario2 = async () => {
    setBusyStep('s2');
    try {
      const res = await api.runDemoScenario2();
      setScenario2(res.analysis);
      setComparison(res.comparison);
      setActiveView('s2');
      onDemoUpdated();
      onToast({
        tone: 'memory',
        title: 'Scenario 2 complete (Experienced Agent)',
        description: res.analysis.memory_banner,
      });
    } catch (err) {
      onToast({
        tone: 'error',
        title: 'Scenario 2 failed',
        description: err instanceof Error ? err.message : 'Error executing Scenario 2.',
      });
    } finally {
      setBusyStep(null);
    }
  };

  const handleOutcomeLearned = (resp: ReportOutcomeResponse) => {
    setOutcomeRecorded(true);
    if (scenario1) {
      setScenario1({ ...scenario1, outcome_recorded: true });
    }
    onDemoUpdated();
    onToast({
      tone: 'memory',
      title: 'Memory updated',
      description: resp.message,
    });
  };

  const displayedAnalysis = activeView === 's2' && scenario2 ? scenario2 : scenario1;

  return (
    <div className="space-y-6">
      {/* Guided Forest Header + 3 Warm Cream Scenario Cards */}
      <Card tone="forest" className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D9B166]">
              <Brain className="w-4 h-4" aria-hidden="true" />
              <span>Guided Two-Scenario Demo</span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#F7F3EA]">
              Watch DataTrace Learn From Experience in Real Time
            </h1>
            <p className="text-xs text-[#D6DDD6] max-w-2xl">
              Step 1 runs a change with zero relevant memory. Step 2 teaches the agent what broke via the Learn step. Step 3 triggers a similar change and shows how Hindsight memory transforms confidence and strategy.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={handleReset}
            disabled={busyStep !== null}
          >
            <RotateCcw className="w-4 h-4" />
            {busyStep === 'reset' ? 'Resetting...' : 'Reset Memory'}
          </Button>
        </div>

        {/* 3 Guided Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div className="rounded-xl border border-[#DDD3BE] bg-[#FFFDF8] text-[#11241C] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[#52665C]">Scenario 1 · Cold Start</span>
                {scenario1 && <Badge tone="neutral">Done</Badge>}
              </div>
              <h2 className="text-sm font-semibold text-[#11241C]">
                orders-api: order_total number -&gt; string
              </h2>
              <p className="text-xs text-[#52665C] leading-relaxed">
                Clears relevant API monetary memories first. Agent relies solely on graph structure.
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleRunScenario1}
              disabled={busyStep !== null}
            >
              <Play className="w-3.5 h-3.5" />
              {busyStep === 's1' ? 'Running Scenario 1...' : 'Run Scenario 1'}
            </Button>
          </div>

          <div className="rounded-xl border border-[#DDD3BE] bg-[#FFFDF8] text-[#11241C] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[#143D2E] font-semibold">Learn Step · Outcome</span>
                {outcomeRecorded && <Badge tone="memory">Learned</Badge>}
              </div>
              <h2 className="text-sm font-semibold text-[#11241C]">
                Report what broke &amp; what fixed it
              </h2>
              <p className="text-xs text-[#52665C] leading-relaxed">
                Log that billing-service crashed, reporting-dashboard showed wrong totals, and versioned APIs worked.
              </p>
            </div>
            <Button
              size="sm"
              variant="memory"
              onClick={() => setOutcomeModalOpen(true)}
              disabled={!scenario1 || busyStep !== null}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Report Outcome
            </Button>
          </div>

          <div className="rounded-xl border border-[#E2A8B5] bg-[#FFFDF8] text-[#11241C] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[#7A1C33] font-semibold">Scenario 2 · Experienced</span>
                {scenario2 && <Badge tone="success">Done</Badge>}
              </div>
              <h2 className="text-sm font-semibold text-[#11241C]">
                payments-api: amount int -&gt; string
              </h2>
              <p className="text-xs text-[#52665C] leading-relaxed">
                Recalls the incident you just taught, names affected services, and cites the proven migration.
              </p>
            </div>
            <Button
              size="sm"
              onClick={handleRunScenario2}
              disabled={busyStep !== null}
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {busyStep === 's2' ? 'Running Scenario 2...' : 'Run Scenario 2'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Side-by-Side Comparison View (The Money Shot) */}
      {comparison && (
        <Card className="p-6 border-[#C4B497] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#11241C]">
                Without Memory vs. With Hindsight Memory
              </h2>
              <p className="text-xs text-[#52665C]">
                Direct comparison on <span className="font-mono text-[#11241C] font-semibold">payments-api.amount</span> (integer cents to decimal string).
              </p>
            </div>
            <Badge tone="primary">
              +{comparison.with_memory.confidence_pct - comparison.without_memory.confidence_pct}% Confidence Gain
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Without Memory */}
            <div className="rounded-xl border border-[#D6CCB6] bg-[#F7F3EA] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#52665C]">Without Memory (Cold Start)</span>
                <span className="font-mono text-lg font-bold tabular-nums text-[#A64B14]">
                  {comparison.without_memory.confidence_pct}% confidence
                </span>
              </div>
              <div className="border-t border-[#E5DEC9] pt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#52665C]">Past incidents recalled</span>
                  <span className="font-mono tabular-nums text-[#11241C]">
                    {comparison.without_memory.recalled_count}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52665C]">Critical / high services flagged</span>
                  <span className="font-mono tabular-nums text-[#11241C]">
                    {comparison.without_memory.high_or_critical_count}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#52665C] shrink-0">Strategy quality</span>
                  <span className="text-[#11241C] text-right">
                    {comparison.without_memory.strategy_specificity}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52665C]">Top action</span>
                  <span className="text-[#11241C] text-right">
                    {comparison.without_memory.top_recommendation}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52665C]">Time to insight</span>
                  <span className="font-mono text-[#52665C]">
                    {comparison.without_memory.time_to_insight_label}
                  </span>
                </div>
              </div>
            </div>

            {/* With Memory (Deep Forest Green Highlight) */}
            <div className="rounded-xl surface-forest p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#F7F3EA] flex items-center gap-1.5">
                  <Brain className="w-4 h-4 text-[#D9B166]" />
                  With Hindsight Memory
                </span>
                <span className="font-mono text-lg font-bold tabular-nums text-[#8FE0B5]">
                  {comparison.with_memory.confidence_pct}% confidence
                </span>
              </div>
              <div className="border-t border-[#285443] pt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#B8CBBF]">Past incidents recalled</span>
                  <span className="font-mono tabular-nums text-[#D9B166] font-semibold">
                    {comparison.with_memory.recalled_count}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#B8CBBF]">Critical / high services flagged</span>
                  <span className="font-mono tabular-nums text-[#F7F3EA] font-semibold">
                    {comparison.with_memory.high_or_critical_count}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#B8CBBF] shrink-0">Strategy quality</span>
                  <span className="text-[#F7F3EA] text-right font-semibold">
                    {comparison.with_memory.strategy_specificity}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#B8CBBF] shrink-0">Top action</span>
                  <span className="text-[#F7F3EA] text-right font-medium">
                    {comparison.with_memory.top_recommendation}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#B8CBBF]">Time to insight</span>
                  <span className="font-mono text-[#8FE0B5]">
                    {comparison.with_memory.time_to_insight_label}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Displayed Scenario Result */}
      {displayedAnalysis && (
        <div className="space-y-4">
          {scenario1 && scenario2 && (
            <div className="flex items-center gap-2">
              <div className="inline-flex p-1 rounded-lg bg-[#EFE9DA] border border-[#D6CCB6]">
                <button
                  type="button"
                  onClick={() => setActiveView('s1')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    activeView === 's1'
                      ? 'bg-[#FFFDF8] text-[#11241C] shadow-xs'
                      : 'text-[#52665C] hover:text-[#11241C]'
                  }`}
                >
                  Inspect Scenario 1 (Cold Start)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('s2')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    activeView === 's2'
                      ? 'bg-[#7A1C33] text-[#FFFDF8]'
                      : 'text-[#52665C] hover:text-[#11241C]'
                  }`}
                >
                  Inspect Scenario 2 (Experienced)
                </button>
              </div>
            </div>
          )}

          {/* Cold-start or Memory-backed Banner */}
          <div
            className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              displayedAnalysis.recalled_incidents.length === 0
                ? 'border-[#ECC5AA] bg-[#FDF0E6]'
                : 'border-[#B6D1C2] bg-[#E8F1EC]'
            }`}
          >
            <div className="flex items-center gap-3">
              {displayedAnalysis.recalled_incidents.length === 0 ? (
                <AlertTriangle className="w-5 h-5 text-[#A64B14] shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-[#145C3E] shrink-0" />
              )}
              <div>
                <p className="text-sm font-semibold text-[#11241C]">
                  {displayedAnalysis.memory_banner}
                </p>
                <p className="text-xs text-[#52665C]">
                  {displayedAnalysis.confidence_explanation}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-sm font-bold tabular-nums text-[#11241C]">
                {Math.round(displayedAnalysis.confidence_score * 100)}% conf
              </span>
              <RiskBadge risk={displayedAnalysis.overall_risk} />
            </div>
          </div>

          {displayedAnalysis.recalled_incidents.length > 0 && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#143D2E] flex items-center gap-2">
                <Brain className="w-4 h-4" />
                Memory Used in This Analysis
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {displayedAnalysis.recalled_incidents.map((mem) => (
                  <div
                    key={mem.incident.id}
                    className="rounded-xl border border-[#B6D1C2] bg-[#E8F1EC] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F291F]">
                        Incident #{mem.incident.incident_number}: {mem.incident.title}
                      </span>
                      <Badge tone="memory">
                        {Math.round(mem.similarity_score * 100)}% match
                      </Badge>
                    </div>
                    <p className="text-xs text-[#143D2E] font-medium">{mem.reused_insight}</p>
                    <p className="text-[11px] text-[#52665C]">
                      Affected previously: {mem.incident.affected_services.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {graphData && (
            <ImpactMap
              graphData={graphData}
              sourceSystem={displayedAnalysis.source_system}
              affectedSystems={displayedAnalysis.affected_systems}
              recalledIncidents={displayedAnalysis.recalled_incidents}
              heightClass="h-[440px]"
            />
          )}

          <RecommendationsPanel
            recommendations={displayedAnalysis.recommendations}
            testsToRun={displayedAnalysis.tests_to_run}
            rollbackPlan={displayedAnalysis.rollback_plan}
            rolloutOrder={displayedAnalysis.rollout_order}
            analysis={displayedAnalysis}
            onCopied={(msg) => onToast({ tone: 'success', title: msg })}
          />
        </div>
      )}

      <OutcomeModal
        open={outcomeModalOpen}
        onClose={() => setOutcomeModalOpen(false)}
        analysis={scenario1}
        defaultValues={{
          affectedServices: ['billing-service', 'reporting-dashboard'],
          failureMode: 'crash',
          fixAttempted:
            'Shipped versioned API (/v1 and /v2 side-by-side) with consumer contract tests and a 2-week deprecation window.',
          worked: true,
          minutes: 165,
          lessons:
            'Changing numeric monetary fields to string crashes billing-service and causes silent wrong totals in reporting-dashboard.',
        }}
        onLearned={handleOutcomeLearned}
      />
    </div>
  );
}
