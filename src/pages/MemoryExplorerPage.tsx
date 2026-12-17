import React, { useEffect, useState } from 'react';
import { Brain, CheckCircle2, Clock, MessageSquareQuote, Search, XCircle } from 'lucide-react';
import type { MemoryIncident, RecalledMemory } from '../../shared/types';
import { api } from '../lib/api';
import { Badge, Button, Card, FailureModeBadge, Skeleton } from '../components/ui/Primitives';

const SUGGESTED_QUESTIONS = [
  'What breaks when numeric monetary fields or order_total change to strings?',
  'Which services break when customer_id changes type?',
  'What happened with kafka-orders-stream format changes?',
];

export function MemoryExplorerPage({
  onToast,
}: {
  onToast: (t: { tone: 'success' | 'error' | 'info' | 'memory'; title: string; description?: string }) => void;
}) {
  const [incidents, setIncidents] = useState<MemoryIncident[]>([]);
  const [backend, setBackend] = useState<'hindsight' | 'local'>('local');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [changeType, setChangeType] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [workedFilter, setWorkedFilter] = useState<'all' | 'worked' | 'failed'>('all');

  const [reflectQuestion, setReflectQuestion] = useState(SUGGESTED_QUESTIONS[0]);
  const [reflecting, setReflecting] = useState(false);
  const [reflectResult, setReflectResult] = useState<{
    synthesis: string;
    backend: 'hindsight' | 'local';
    recalled: RecalledMemory[];
  } | null>(null);

  const fetchMemories = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMemory({
        q: searchQuery,
        change_type: changeType,
        service: serviceFilter,
        worked: workedFilter,
      });
      setIncidents(res.incidents);
      setBackend(res.memory_backend);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load memories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMemories();
  }, [changeType, serviceFilter, workedFilter]);

  const handleReflect = async (q?: string) => {
    const query = (q ?? reflectQuestion).trim();
    if (query.length < 3) return;
    setReflectQuestion(query);
    setReflecting(true);
    try {
      const res = await api.reflectMemory(query);
      setReflectResult({
        synthesis: res.synthesis,
        backend: res.backend,
        recalled: res.recalled,
      });
    } catch (err) {
      onToast({
        tone: 'error',
        title: 'Reflection failed',
        description: err instanceof Error ? err.message : 'Unable to query organizational memory.',
      });
    } finally {
      setReflecting(false);
    }
  };

  const handleResetSeed = async () => {
    try {
      await api.resetDemo('seed');
      await fetchMemories();
      onToast({ tone: 'memory', title: 'Restored NovaCart seed memories' });
    } catch {
      onToast({ tone: 'error', title: 'Failed to restore seed memories' });
    }
  };

  const uniqueServices = Array.from(
    new Set(incidents.flatMap((i) => [i.source_system, ...i.affected_services]))
  ).sort();

  return (
    <div className="space-y-6">
      {/* Ask Organizational Memory (Hindsight Reflect) */}
      <Card tone="forest" className="p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D9B166]">
              <Brain className="w-4 h-4" aria-hidden="true" />
              <span>Hindsight Reflect · Ask Organizational Memory</span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#F7F3EA] mt-1">
              Memory Explorer
            </h1>
            <p className="text-xs text-[#D6DDD6] mt-0.5">
              Synthesize cross-incident lessons via <span className="font-mono">reflect()</span> or browse every retained production outcome below.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleResetSeed}>
            Restore Full Seed Bank
          </Button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleReflect();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            aria-label="Ask DataTrace organizational memory"
            value={reflectQuestion}
            onChange={(e) => setReflectQuestion(e.target.value)}
            placeholder="Ask anything about past NovaCart incidents, failures, or fixes..."
            className="flex-1 bg-[#091A13] border border-[#285443] rounded-lg px-3.5 py-2 text-sm text-[#F7F3EA] placeholder:text-[#9CB2A7] focus:outline-none focus:border-[#D9B166]"
          />
          <Button type="submit" disabled={reflecting}>
            <MessageSquareQuote className="w-4 h-4" />
            {reflecting ? 'Reflecting...' : 'Reflect on Memory'}
          </Button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void handleReflect(q)}
              className="px-2.5 py-1 text-xs rounded-md bg-[#163A2C] border border-[#285443] text-[#DFD4BC] hover:text-[#F7F3EA] hover:border-[#D9B166] transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {reflectResult && (
          <div className="rounded-xl border border-[#2C5D49] bg-[#0B2018] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-[#D9B166] font-semibold">
              <span>Synthesized Answer ({reflectResult.backend === 'hindsight' ? 'Hindsight Reflect' : 'LocalMemory Reflect'})</span>
              <span className="font-mono">{reflectResult.recalled.length} incident(s) cited</span>
            </div>
            <p className="text-sm text-[#F7F3EA] leading-relaxed">{reflectResult.synthesis}</p>
            {reflectResult.recalled.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-[#B8CBBF]">
                {reflectResult.recalled.map((r) => (
                  <span key={r.incident.id} className="font-mono">
                    #{r.incident.incident_number} ({Math.round(r.similarity_score * 100)}%) · {r.incident.source_system}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Search & Filters */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between text-xs text-[#52665C]">
          <span>Stored Organizational Incidents ({incidents.length})</span>
          <span className="font-mono text-[#143D2E] font-semibold">
            {backend === 'hindsight' ? 'HindsightMemory' : 'LocalMemory SQLite'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchMemories();
            }}
            className="md:col-span-5 relative"
          >
            <Search className="w-4 h-4 text-[#52665C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search remembered incidents"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search incidents, fields, services, lessons..."
              className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg pl-9 pr-3 py-2 text-sm text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
            />
          </form>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by change type"
              value={changeType}
              onChange={(e) => setChangeType(e.target.value)}
              className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
            >
              <option value="all">All types</option>
              <option value="api_field_change">API field</option>
              <option value="column_type_change">Column type</option>
              <option value="column_rename_or_drop">Rename / drop</option>
              <option value="enum_change">Enum change</option>
              <option value="nullability_change">Nullability</option>
              <option value="pipeline_schedule_or_format_change">Pipeline format</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by service"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm font-mono text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
            >
              <option value="all">All services</option>
              {uniqueServices.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center p-1 rounded-lg bg-[#EFE9DA] border border-[#D6CCB6]">
            {(['all', 'worked', 'failed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setWorkedFilter(tab)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer transition-colors ${
                  workedFilter === tab
                    ? 'bg-[#7A1C33] text-[#FFFDF8]'
                    : 'text-[#52665C] hover:text-[#11241C]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error && (
        <Card className="p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-[#8E1733]">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void fetchMemories()}>
            Retry
          </Button>
        </Card>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : incidents.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Brain className="w-8 h-8 text-[#143D2E] mx-auto" />
          <p className="text-base font-semibold text-[#11241C]">No matching incidents in memory</p>
          <p className="text-xs text-[#52665C] max-w-md mx-auto">
            Try clearing your filters, reporting a new outcome from an analysis, or restoring the NovaCart seed bank.
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setSearchQuery('');
              setChangeType('all');
              setServiceFilter('all');
              setWorkedFilter('all');
            }}
          >
            Clear Filters
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => (
            <Card key={inc.id} interactive className="p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#52665C]">
                    <span className="font-mono font-semibold text-[#7A1C33]">
                      Incident #{inc.incident_number}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#11241C] font-medium">
                      {inc.source_system}.{inc.field_or_column}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{inc.change_type.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {inc.time_to_resolve_minutes}m
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-[#11241C]">{inc.title}</h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <FailureModeBadge mode={inc.failure_mode} />
                  {inc.worked ? (
                    <Badge tone="success">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Worked
                    </Badge>
                  ) : (
                    <Badge tone="danger">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Failed
                    </Badge>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#11241C]/88 leading-relaxed">{inc.change_description}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[#E5DEC9] pt-3 text-xs">
                <div>
                  <p className="font-semibold text-[#52665C] mb-1">Fix attempted</p>
                  <p className="text-[#11241C] leading-relaxed">{inc.fix_attempted}</p>
                </div>
                <div>
                  <p className="font-semibold text-[#143D2E] mb-1">Lessons learned</p>
                  <p className="text-[#11241C] leading-relaxed">{inc.lessons_learned}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#52665C] pt-1">
                <span>Affected services:</span>
                <span className="font-mono text-[#11241C]">
                  {inc.affected_services.join(' · ')}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
