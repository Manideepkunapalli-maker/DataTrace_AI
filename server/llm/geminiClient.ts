import { GoogleGenAI } from '@google/genai';
import type {
  AffectedSystem,
  ChangeType,
  RecalledMemory,
  RecommendationStep,
  RiskLevel,
} from '../../shared/types';
import type { DownstreamImpactCandidate } from '../graph/dependencyGraph';

export interface GeminiSynthesisOutput {
  overall_risk: RiskLevel;
  confidence_score: number;
  confidence_explanation: string;
  affected_overrides: Array<{
    node_id: string;
    risk: RiskLevel;
    failure_mode: 'crash' | 'silent_wrong_result' | 'silent_drop' | 'none';
    plain_english_why: string;
    technical_details: string;
  }>;
  recommendations: RecommendationStep[];
  tests_to_run: string[];
  rollback_plan: string;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.length > 10);
}

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

export async function synthesizeWithGemini(params: {
  sourceSystem: string;
  fieldOrColumn: string;
  changeDiff: string;
  classification: ChangeType;
  candidates: DownstreamImpactCandidate[];
  recalled: RecalledMemory[];
  reflectionSynthesis: string;
}): Promise<GeminiSynthesisOutput | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  const promptPayload = {
    source_system: params.sourceSystem,
    field_or_column: params.fieldOrColumn,
    change_diff: params.changeDiff,
    classification: params.classification,
    downstream_graph_candidates: params.candidates.slice(0, 10).map((c) => ({
      node_id: c.node.id,
      type: c.node.type,
      owner_team: c.node.owner_team,
      hop_distance: c.hopDistance,
      path: c.path,
      baseline_risk: c.baselineRisk,
      baseline_failure_mode: c.baselineFailureMode,
      description: c.node.description,
    })),
    recalled_historical_incidents: params.recalled.map((r) => ({
      incident_id: r.incident.id,
      incident_number: r.incident.incident_number,
      similarity: r.similarity_score,
      title: r.incident.title,
      affected_services: r.incident.affected_services,
      failure_mode: r.incident.failure_mode,
      fix_attempted: r.incident.fix_attempted,
      worked: r.incident.worked,
      lessons_learned: r.incident.lessons_learned,
    })),
    memory_reflection: params.reflectionSynthesis,
  };

  const schema = {
    type: 'object',
    properties: {
      overall_risk: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
      confidence_score: { type: 'number' },
      confidence_explanation: { type: 'string' },
      affected_overrides: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            node_id: { type: 'string' },
            risk: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
            failure_mode: {
              type: 'string',
              enum: ['crash', 'silent_wrong_result', 'silent_drop', 'none'],
            },
            plain_english_why: { type: 'string' },
            technical_details: { type: 'string' },
          },
          required: ['node_id', 'risk', 'failure_mode', 'plain_english_why', 'technical_details'],
        },
      },
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            order: { type: 'integer' },
            title: { type: 'string' },
            action: { type: 'string' },
            rationale: { type: 'string' },
            citing_incident_number: { type: ['integer', 'null'] },
            citing_incident_id: { type: ['string', 'null'] },
            is_anti_pattern_warning: { type: 'boolean' },
          },
          required: [
            'order',
            'title',
            'action',
            'rationale',
            'citing_incident_number',
            'citing_incident_id',
            'is_anti_pattern_warning',
          ],
        },
      },
      tests_to_run: { type: 'array', items: { type: 'string' } },
      rollback_plan: { type: 'string' },
    },
    required: [
      'overall_risk',
      'confidence_score',
      'confidence_explanation',
      'affected_overrides',
      'recommendations',
      'tests_to_run',
      'rollback_plan',
    ],
  };

  try {
    const interactionPromise = ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        'You are DataTrace AI, a senior reliability & data architect for NovaCart. ' +
        'Given a data change, dependency graph candidates, and recalled historical incidents from Hindsight memory, ' +
        'produce concise, concrete impact explanations. Write plain_english_why so a non-engineer PM/exec immediately understands the business impact, ' +
        'and put schema/serialization details in technical_details. If no historical incidents were recalled, keep confidence_score <= 0.58 and give generic safe advice. ' +
        'If relevant historical incidents were recalled, boost confidence_score (0.82-0.96) and cite exact incident numbers.',
      input: JSON.stringify(promptPayload),
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 12000);
    });

    const interaction = await Promise.race([interactionPromise, timeoutPromise]);
    if (!interaction) return null;

    const raw = interaction.output_text?.trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GeminiSynthesisOutput;
    parsed.confidence_score = Math.min(0.98, Math.max(0.25, Number(parsed.confidence_score)));
    return parsed;
  } catch {
    return null;
  }
}

export function mergeGeminiOverrides(
  baseline: AffectedSystem[],
  gemini: GeminiSynthesisOutput | null
): AffectedSystem[] {
  if (!gemini?.affected_overrides?.length) return baseline;
  const map = new Map(gemini.affected_overrides.map((o) => [o.node_id, o]));
  return baseline.map((item) => {
    const ov = map.get(item.node_id);
    if (!ov) return item;
    return {
      ...item,
      risk: ov.risk,
      failure_mode: ov.failure_mode,
      plain_english_why: ov.plain_english_why || item.plain_english_why,
      technical_details: ov.technical_details || item.technical_details,
    };
  });
}
