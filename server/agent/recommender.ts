import type { RecommendationStep } from '../../shared/types';
import type { AnalyzedImpact } from './analyzer';

export interface RecommendationPlan {
  recommendations: RecommendationStep[];
  tests_to_run: string[];
  rollback_plan: string;
  rollout_order: string[];
}

export function buildRecommendations(analyzed: AnalyzedImpact): RecommendationPlan {
  const { gemini_output, deterministic_baseline } = analyzed;

  if (gemini_output && gemini_output.recommendations?.length > 0) {
    return {
      recommendations: gemini_output.recommendations.map((r, idx) => ({
        ...r,
        order: idx + 1,
      })),
      tests_to_run:
        gemini_output.tests_to_run?.length > 0
          ? gemini_output.tests_to_run
          : deterministic_baseline.tests_to_run,
      rollback_plan: gemini_output.rollback_plan || deterministic_baseline.rollback_plan,
      rollout_order: deterministic_baseline.rollout_order,
    };
  }

  return {
    recommendations: deterministic_baseline.recommendations,
    tests_to_run: deterministic_baseline.tests_to_run,
    rollback_plan: deterministic_baseline.rollback_plan,
    rollout_order: deterministic_baseline.rollout_order,
  };
}
