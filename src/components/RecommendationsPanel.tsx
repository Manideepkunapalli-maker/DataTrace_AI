import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  CheckSquare,
  Copy,
  Download,
  FlaskConical,
  ListOrdered,
  RotateCcw,
  Square,
} from 'lucide-react';
import type { AnalysisResult, RecommendationStep } from '../../shared/types';
import { Badge, Button, Card } from './ui/Primitives';

export function RecommendationsPanel({
  recommendations,
  testsToRun,
  rollbackPlan,
  rolloutOrder,
  analysis,
  onCopied,
}: {
  recommendations: RecommendationStep[];
  testsToRun: string[];
  rollbackPlan: string;
  rolloutOrder: string[];
  analysis?: AnalysisResult;
  onCopied?: (msg: string) => void;
}) {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  const toggleStep = (order: number) => {
    setCheckedSteps((prev) => ({ ...prev, [order]: !prev[order] }));
  };

  const completedCount = recommendations.filter((r) => checkedSteps[r.order]).length;

  const handleCopyMarkdown = async () => {
    const lines = [
      `## DataTrace AI Migration Plan${analysis ? ` — ${analysis.source_system}.${analysis.field_or_column}` : ''}`,
      '',
      ...recommendations.map(
        (s) =>
          `- [ ] **0${s.order}. ${s.title}**${s.citing_incident_number ? ` *(Incident #${s.citing_incident_number})*` : ''}\n  ${s.action}\n  *Why:* ${s.rationale}`
      ),
      '',
      '### Safe Rollout Order',
      ...rolloutOrder.map((r) => `- ${r}`),
      '',
      '### Tests to Run',
      ...testsToRun.map((t) => `- ${t}`),
      '',
      '### Rollback Plan',
      rollbackPlan,
    ];
    const markdown = lines.join('\n');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(markdown);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopied(true);
      onCopied?.('Migration checklist copied as Markdown for your PR');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = markdown;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        onCopied?.('Migration checklist copied as Markdown for your PR');
        setTimeout(() => setCopied(false), 2000);
      } catch {
        onCopied?.('Unable to access clipboard in this browser');
      }
    }
  };

  const handleDownloadJson = () => {
    const payload = analysis ?? {
      recommendations,
      rollout_order: rolloutOrder,
      tests_to_run: testsToRun,
      rollback_plan: rollbackPlan,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `datatrace-${analysis?.source_system ?? 'migration-plan'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onCopied?.('Downloaded full JSON impact report');
  };

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#11241C]">
              Ordered Migration Plan
            </h3>
            <p className="text-xs text-[#52665C] mt-0.5">
              Preventive steps grounded in recalled incident resolutions and anti-pattern warnings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono tabular-nums text-[#52665C] mr-1">
              {completedCount}/{recommendations.length} completed
            </span>
            <Button size="sm" variant="secondary" onClick={() => void handleCopyMarkdown()}>
              {copied ? <Check className="w-3.5 h-3.5 text-[#145C3E]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied Markdown' : 'Copy PR Plan'}
            </Button>
            <Button size="sm" variant="ghost" onClick={handleDownloadJson}>
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </Button>
          </div>
        </div>

        <div className="divide-y divide-[#E5DEC9]">
          {recommendations.map((step) => {
            const isChecked = Boolean(checkedSteps[step.order]);
            return (
              <div key={step.order} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleStep(step.order)}
                    aria-label={`Mark step ${step.order} ${step.title} as ${isChecked ? 'incomplete' : 'complete'}`}
                    className="mt-0.5 text-[#52665C] hover:text-[#7A1C33] cursor-pointer shrink-0"
                  >
                    {isChecked ? (
                      <CheckSquare className="w-5 h-5 text-[#145C3E]" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono tabular-nums text-[#7A1C33] font-semibold">
                        0{step.order}
                      </span>
                      <span
                        className={`text-sm font-semibold ${
                          isChecked ? 'line-through text-[#52665C]' : 'text-[#11241C]'
                        }`}
                      >
                        {step.title}
                      </span>
                      {step.is_anti_pattern_warning && (
                        <Badge tone="danger">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          Anti-pattern warning
                        </Badge>
                      )}
                      {step.citing_incident_number !== null && (
                        <Badge tone="memory">
                          <Brain className="w-3 h-3" aria-hidden="true" />
                          Based on incident #{step.citing_incident_number}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-[#11241C]/90 mt-1.5 leading-relaxed">
                      {step.action}
                    </p>
                    <p className="text-xs text-[#52665C] mt-1 leading-relaxed">
                      {step.rationale}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card interactive className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#11241C] mb-3">
            <ListOrdered className="w-4 h-4 text-[#7A1C33]" aria-hidden="true" />
            <span>Safe Rollout Order</span>
          </div>
          <ul className="space-y-2 text-xs text-[#11241C]/85 leading-relaxed">
            {rolloutOrder.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </Card>

        <Card interactive className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#11241C] mb-3">
            <FlaskConical className="w-4 h-4 text-[#143D2E]" aria-hidden="true" />
            <span>Tests to Run</span>
          </div>
          <ul className="space-y-2 text-xs text-[#11241C]/85 leading-relaxed list-disc pl-4">
            {testsToRun.map((test, i) => (
              <li key={i}>{test}</li>
            ))}
          </ul>
        </Card>

        <Card interactive className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#11241C] mb-3">
            <RotateCcw className="w-4 h-4 text-[#A64B14]" aria-hidden="true" />
            <span>Rollback Plan</span>
          </div>
          <p className="text-xs text-[#11241C]/85 leading-relaxed">{rollbackPlan}</p>
        </Card>
      </div>
    </div>
  );
}
