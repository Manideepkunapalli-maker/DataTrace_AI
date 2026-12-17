import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Brain, Database, PlayCircle, ShieldCheck, TrendingUp } from 'lucide-react';
import type { AnalysisResult, DashboardStats } from '../../shared/types';
import { Badge, Button, Card, RiskBadge, Skeleton } from '../components/ui/Primitives';

export function DashboardPage({
  stats,
  loading,
  error,
  onRetry,
  onNavigate,
  onSelectAnalysis,
}: {
  stats: DashboardStats | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (page: 'analyze' | 'demo' | 'memory' | 'map') => void;
  onSelectAnalysis: (analysis: AnalysisResult) => void;
}) {
  if (error) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-base font-semibold text-[#8E1733]">Unable to load dashboard</p>
        <p className="text-sm text-[#52665C]">{error}</p>
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      </Card>
    );
  }

  if (loading || !stats) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-40 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Deep Forest Green Editorial Hero */}
      <Card tone="forest" className="p-6 md:p-8 relative overflow-hidden">
        <div className="linen-grid absolute inset-0 pointer-events-none opacity-60" />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 88% 18%, rgba(122,28,51,0.36), transparent 46%), radial-gradient(circle at 12% 90%, rgba(198,151,73,0.16), transparent 48%)',
          }}
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#DFD4BC] font-medium">
              <Brain className="w-4 h-4 text-[#D9B166]" aria-hidden="true" />
              <span>NovaCart Organizational Memory</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#F7F3EA]">
                {stats.memory_backend === 'hindsight' ? 'HindsightMemory Active' : 'LocalMemory SQLite'}
              </span>
            </div>
            <h1 className="font-display text-2xl md:text-3xl font-semibold text-[#F7F3EA] tracking-tight text-balance">
              Remember the hidden consequences of every data change
            </h1>
            <p className="text-sm text-[#D6DDD6] leading-relaxed">
              Detect schema, API, and pipeline diffs, recall historical incidents from Hindsight memory, trace downstream blast radius, and learn from real production outcomes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button variant="secondary" onClick={() => onNavigate('analyze')}>
              Analyze a Change
              <ArrowRight className="w-4 h-4" />
            </Button>
            <Button onClick={() => onNavigate('demo')}>
              <PlayCircle className="w-4 h-4" />
              Launch 2-Scenario Demo
            </Button>
          </div>
        </div>
      </Card>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card interactive className="p-5">
          <p className="text-xs font-medium text-[#52665C]">Total Changes Analyzed</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#11241C] mt-2">
            {stats.total_changes_analyzed}
          </p>
          <p className="text-xs text-[#52665C] mt-1">Across 15 NovaCart systems</p>
        </Card>

        <Card interactive className="p-5">
          <p className="text-xs font-medium text-[#52665C]">Incidents Prevented</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#7A1C33] mt-2">
            {stats.incidents_prevented}
          </p>
          <p className="text-xs text-[#52665C] mt-1">Matched with proven fixes</p>
        </Card>

        <Card interactive className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#52665C]">Memory Bank Size</p>
            <Brain className="w-4 h-4 text-[#143D2E]" aria-hidden="true" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#143D2E] mt-2">
            {stats.memory_count}
          </p>
          <p className="text-xs text-[#52665C] mt-1">
            {stats.worked_fix_count} worked · {stats.failed_fix_count} anti-patterns
          </p>
        </Card>

        <Card interactive className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#52665C]">Avg Confidence</p>
            <TrendingUp className="w-4 h-4 text-[#7A1C33]" aria-hidden="true" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#11241C] mt-2">
            {stats.avg_confidence}%
          </p>
          <p className="text-xs text-[#52665C] mt-1">Rises as memory grows</p>
        </Card>
      </div>

      {/* Confidence Trend + NovaCart Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <Card className="lg:col-span-7 min-w-0 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#11241C]">
                Confidence Trend Over Memory Growth
              </h2>
              <p className="text-xs text-[#52665C] mt-0.5">
                Agent prediction confidence climbs as Hindsight accumulates verified outcomes.
              </p>
            </div>
            <Badge tone="memory">Memory-Backed</Badge>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height={224} minWidth={0} debounce={80}>
              <AreaChart data={stats.confidence_trend}>
                <defs>
                  <linearGradient id="confGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7A1C33" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#143D2E" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E2D9C5" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#52665C" fontSize={12} tickLine={false} />
                <YAxis
                  domain={[0, 100]}
                  stroke="#52665C"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFDF8',
                    borderColor: '#CFC3AC',
                    borderRadius: '10px',
                    color: '#11241C',
                    fontSize: '12px',
                    boxShadow: '0 8px 20px rgba(15,41,31,0.12)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="confidence"
                  name="Confidence %"
                  stroke="#7A1C33"
                  strokeWidth={2.5}
                  fill="url(#confGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#11241C]">NovaCart Coverage</h2>
            <p className="text-xs text-[#52665C] leading-relaxed">
              The dependency graph continuously monitors 3 core datastores, 3 REST APIs, 2 event/batch pipelines, and 7 downstream business services.
            </p>
            <div className="border-t border-[#E5DEC9] pt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#52665C] flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-[#7A1C33]" />
                  High-risk shared key
                </span>
                <span className="font-mono text-[#11241C] font-medium">customers_db.customer_id</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#52665C] flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#145C3E]" />
                  Top silent failure risk
                </span>
                <span className="font-mono text-[#11241C] font-medium">reporting-dashboard</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#52665C] flex items-center gap-2">
                  <Brain className="w-3.5 h-3.5 text-[#143D2E]" />
                  Memory operations
                </span>
                <span className="font-mono text-[#143D2E] font-medium">retain · recall · reflect</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Button variant="secondary" size="sm" onClick={() => onNavigate('map')}>
              Explore Impact Map
            </Button>
            <Button variant="memory" size="sm" onClick={() => onNavigate('memory')}>
              Browse Memory Bank
            </Button>
          </div>
        </Card>
      </div>

      {/* Recent Analyses */}
      <Card className="p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#11241C]">Recent Analyses</h2>
            <p className="text-xs text-[#52665C] mt-0.5">
              Click any completed analysis to inspect its impact map, recalled memories, and migration steps.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('analyze')}>
            New Analysis
          </Button>
        </div>

        {stats.recent_analyses.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#CFC3AC] bg-[#F7F3EA] rounded-xl space-y-3">
            <p className="text-sm font-semibold text-[#11241C]">No live analyses recorded in this session yet</p>
            <p className="text-xs text-[#52665C] max-w-md mx-auto">
              Run a schema or API diff check, or launch the guided Two-Scenario Demo to watch DataTrace learn in real time.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <Button size="sm" onClick={() => onNavigate('demo')}>
                Run Two-Scenario Demo
              </Button>
              <Button variant="secondary" size="sm" onClick={() => onNavigate('analyze')}>
                Analyze Custom Diff
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#E5DEC9]">
            {stats.recent_analyses.slice(0, 6).map((item) => (
              <button
                key={item.analysis_id}
                type="button"
                onClick={() => onSelectAnalysis(item)}
                className="w-full py-3.5 px-3 -mx-1 rounded-lg hover:bg-[#EFE9DA] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#52665C]">
                    <span className="font-mono text-[#11241C] font-medium">{item.source_system}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.field_or_column}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.classification.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-sm font-medium text-[#11241C] truncate">
                    {item.change_summary}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-[#143D2E] font-medium">
                    {item.recalled_incidents.length} mem
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#11241C]">
                    {Math.round(item.confidence_score * 100)}% conf
                  </span>
                  <RiskBadge risk={item.overall_risk} />
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
