import type { AffectedSystem, RiskLevel } from '../../shared/types';
import type { DependencyGraph } from '../graph/dependencyGraph';
import { buildDeterministicAnalysis } from '../llm/fallbackRules';
import { mergeGeminiOverrides, synthesizeWithGemini, type GeminiSynthesisOutput } from '../llm/geminiClient';
import type { DetectedChange } from './detector';
import type { RecallOutput } from './recaller';

export interface AnalyzedImpact {
  overall_risk: RiskLevel;
  confidence_score: number;
  confidence_explanation: string;
  affected_systems: AffectedSystem[];
  gemini_output: GeminiSynthesisOutput | null;
  llm_provider: 'gemini' | 'deterministic_fallback';
  deterministic_baseline: ReturnType<typeof buildDeterministicAnalysis>;
}

export async function analyzeImpact(
  graph: DependencyGraph,
  detected: DetectedChange,
  recallOutput: RecallOutput,
  rawDiff: string
): Promise<AnalyzedImpact> {
  const candidates = graph.findDownstreamImpacts(
    detected.source_system,
    detected.field_or_column,
    detected.classification
  );

  const deterministic = buildDeterministicAnalysis({
    sourceSystem: detected.source_system,
    fieldOrColumn: detected.field_or_column,
    changeDiff: rawDiff,
    classification: detected.classification,
    candidates,
    recalled: recallOutput.recalled,
  });

  const gemini = await synthesizeWithGemini({
    sourceSystem: detected.source_system,
    fieldOrColumn: detected.field_or_column,
    changeDiff: rawDiff,
    classification: detected.classification,
    candidates,
    recalled: recallOutput.recalled,
    reflectionSynthesis: recallOutput.reflectionSynthesis,
  });

  if (!gemini) {
    return {
      overall_risk: deterministic.overall_risk,
      confidence_score: deterministic.confidence_score,
      confidence_explanation: deterministic.confidence_explanation,
      affected_systems: deterministic.affected_systems,
      gemini_output: null,
      llm_provider: 'deterministic_fallback',
      deterministic_baseline: deterministic,
    };
  }

  // Enforce cold-start vs memory-backed guardrails so confidence honestly reflects memory
  const hasMemories = recallOutput.recalled.length > 0;
  const boundedConfidence = hasMemories
    ? Math.max(deterministic.confidence_score, Math.min(0.96, gemini.confidence_score))
    : Math.min(0.58, gemini.confidence_score);

  return {
    overall_risk: gemini.overall_risk,
    confidence_score: Number(boundedConfidence.toFixed(2)),
    confidence_explanation: gemini.confidence_explanation || deterministic.confidence_explanation,
    affected_systems: mergeGeminiOverrides(deterministic.affected_systems, gemini),
    gemini_output: gemini,
    llm_provider: 'gemini',
    deterministic_baseline: deterministic,
  };
}
