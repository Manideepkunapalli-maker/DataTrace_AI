import React, { useEffect, useState } from 'react';
import { Brain, CheckCircle2 } from 'lucide-react';
import type {
  AnalysisResult,
  FailureMode,
  ReportOutcomeResponse,
} from '../../shared/types';
import { api } from '../lib/api';
import { Button, Modal } from './ui/Primitives';

const NOVACART_SERVICES = [
  'billing-service',
  'reporting-dashboard',
  'order-service',
  'recommendation-service',
  'crm-sync-job',
  'fraud-detector',
  'notification-service',
  'nightly-etl',
  'kafka-orders-stream',
  'analytics_warehouse',
  'customer-api',
  'orders-api',
  'payments-api',
];

export function OutcomeModal({
  open,
  onClose,
  analysis,
  defaultValues,
  onLearned,
}: {
  open: boolean;
  onClose: () => void;
  analysis: AnalysisResult | null;
  defaultValues?: {
    affectedServices?: string[];
    failureMode?: FailureMode;
    fixAttempted?: string;
    worked?: boolean;
    minutes?: number;
    lessons?: string;
  };
  onLearned: (response: ReportOutcomeResponse) => void;
}) {
  const [selectedServices, setSelectedServices] = useState<string[]>(
    defaultValues?.affectedServices ?? ['billing-service', 'reporting-dashboard']
  );
  const [failureMode, setFailureMode] = useState<FailureMode>(
    defaultValues?.failureMode ?? 'crash'
  );
  const [fixAttempted, setFixAttempted] = useState(
    defaultValues?.fixAttempted ??
      'Shipped versioned API (/v1 and /v2 side-by-side) with consumer contract tests and a 2-week deprecation window.'
  );
  const [worked, setWorked] = useState(defaultValues?.worked ?? true);
  const [minutes, setMinutes] = useState(defaultValues?.minutes ?? 150);
  const [lessons, setLessons] = useState(
    defaultValues?.lessons ??
      'Changing numeric monetary fields to strings crashes strict parsers like billing-service and causes silent total skew in reporting-dashboard.'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [learnedResult, setLearnedResult] = useState<ReportOutcomeResponse | null>(null);

  const wasOpenRef = React.useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setLearnedResult(null);
      setError(null);
      if (defaultValues?.affectedServices) setSelectedServices(defaultValues.affectedServices);
      if (defaultValues?.failureMode) setFailureMode(defaultValues.failureMode);
      if (defaultValues?.fixAttempted) setFixAttempted(defaultValues.fixAttempted);
      if (defaultValues?.worked !== undefined) setWorked(defaultValues.worked);
      if (defaultValues?.minutes !== undefined) setMinutes(defaultValues.minutes);
      if (defaultValues?.lessons) setLessons(defaultValues.lessons);
    }
    wasOpenRef.current = open;
  }, [open, defaultValues]);

  const toggleService = (svc: string) => {
    setSelectedServices((prev) =>
      prev.includes(svc) ? prev.filter((s) => s !== svc) : [...prev, svc]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!analysis) return;
    if (selectedServices.length === 0) {
      setError('Select at least one service that was actually affected.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const resp = await api.reportOutcome({
        analysis_id: analysis.analysis_id,
        change_description: analysis.change_summary,
        change_type: analysis.classification,
        source_system: analysis.source_system,
        field_or_column: analysis.field_or_column,
        actually_affected_services: selectedServices,
        actual_failure_mode: failureMode,
        fix_attempted: fixAttempted,
        worked,
        time_to_resolve_minutes: Number(minutes) || 60,
        lessons_learned: lessons,
      });
      setLearnedResult(resp);
      onLearned(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store outcome.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Report Actual Outcome (Learn Step)"
      description="Teach DataTrace what actually broke and which fix worked so future analyses become sharper."
    >
      {learnedResult ? (
        <div className="py-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#143D2E] border border-[#C69749]/60 flex items-center justify-center mx-auto shadow-md">
            <Brain className="w-6 h-6 text-[#F7F3EA]" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#145C3E]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Memory updated</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-[#11241C] mt-1">
              Incident #{learnedResult.incident.incident_number} retained
            </h3>
            <p className="text-sm text-[#52665C] mt-1 max-w-md mx-auto">
              {learnedResult.message}
            </p>
          </div>
          <div className="pt-2">
            <Button onClick={onClose}>Continue</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-[#FBEAED] border border-[#E8B4BF] text-xs text-[#8E1733]">
              {error}
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-[#11241C] mb-2">
              Which services actually broke or misbehaved?
            </span>
            <div className="flex flex-wrap gap-2">
              {NOVACART_SERVICES.map((svc) => {
                const active = selectedServices.includes(svc);
                return (
                  <button
                    key={svc}
                    type="button"
                    onClick={() => toggleService(svc)}
                    className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#7A1C33] border-[#5C1224] text-[#FFFDF8]'
                        : 'bg-[#F7F3EA] border-[#D6CCB6] text-[#52665C] hover:text-[#11241C] hover:border-[#B5A588]'
                    }`}
                  >
                    {svc}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="outcome-failure-mode" className="block text-xs font-semibold text-[#11241C] mb-1.5">
                Actual failure mode
              </label>
              <select
                id="outcome-failure-mode"
                value={failureMode}
                onChange={(e) => setFailureMode(e.target.value as FailureMode)}
                className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
              >
                <option value="crash">Service Crash</option>
                <option value="silent_wrong_result">Silent Wrong Result</option>
                <option value="silent_drop">Silent Record Drop</option>
                <option value="none">No Failure (Prevented)</option>
              </select>
            </div>

            <div>
              <label htmlFor="outcome-minutes" className="block text-xs font-semibold text-[#11241C] mb-1.5">
                Time to resolve (minutes)
              </label>
              <input
                id="outcome-minutes"
                type="number"
                min={1}
                max={10080}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#11241C] mb-1.5">
              Did the fix work?
            </span>
            <div className="inline-flex p-1 rounded-lg bg-[#EFE9DA] border border-[#D6CCB6]">
              <button
                type="button"
                onClick={() => setWorked(true)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  worked ? 'bg-[#143D2E] text-[#F7F3EA]' : 'text-[#52665C] hover:text-[#11241C]'
                }`}
              >
                Fix Worked
              </button>
              <button
                type="button"
                onClick={() => setWorked(false)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  !worked ? 'bg-[#7A1C33] text-[#FFFDF8]' : 'text-[#52665C] hover:text-[#11241C]'
                }`}
              >
                Fix Failed (Anti-pattern)
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="outcome-fix" className="block text-xs font-semibold text-[#11241C] mb-1.5">
              Fix attempted
            </label>
            <textarea
              id="outcome-fix"
              rows={2}
              required
              value={fixAttempted}
              onChange={(e) => setFixAttempted(e.target.value)}
              className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
            />
          </div>

          <div>
            <label htmlFor="outcome-lessons" className="block text-xs font-semibold text-[#11241C] mb-1.5">
              Lessons learned
            </label>
            <textarea
              id="outcome-lessons"
              rows={2}
              required
              value={lessons}
              onChange={(e) => setLessons(e.target.value)}
              className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg px-3 py-2 text-sm text-[#11241C] focus:outline-none focus:border-[#7A1C33]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Retaining to Memory...' : 'Save Outcome to Memory'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
