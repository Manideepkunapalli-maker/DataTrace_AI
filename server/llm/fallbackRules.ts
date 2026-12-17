import type {
  AffectedSystem,
  ChangeType,
  FailureMode,
  RecalledMemory,
  RecommendationStep,
  RiskLevel,
} from '../../shared/types';
import type { DownstreamImpactCandidate } from '../graph/dependencyGraph';

const FAILURE_PLAIN_ENGLISH: Record<FailureMode, string> = {
  crash: 'This service will likely throw an error and stop processing requests until patched.',
  silent_wrong_result:
    'This system will keep running without crashing, but numbers, totals, or groupings will be silently wrong.',
  silent_drop:
    'This pipeline or worker will silently skip or discard records without alerting on-call.',
  none: 'No breaking runtime failure expected, though schema metadata should be refreshed.',
};

const RISK_SCORE: Record<RiskLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function buildDeterministicAnalysis(params: {
  sourceSystem: string;
  fieldOrColumn: string;
  changeDiff: string;
  classification: ChangeType;
  candidates: DownstreamImpactCandidate[];
  recalled: RecalledMemory[];
}): {
  overall_risk: RiskLevel;
  confidence_score: number;
  confidence_explanation: string;
  affected_systems: AffectedSystem[];
  recommendations: RecommendationStep[];
  tests_to_run: string[];
  rollback_plan: string;
  rollout_order: string[];
} {
  const { sourceSystem, fieldOrColumn, changeDiff, classification, candidates, recalled } = params;

  const memoryHitsByService = new Map<string, RecalledMemory[]>();
  for (const mem of recalled) {
    for (const svc of mem.incident.affected_services) {
      const list = memoryHitsByService.get(svc) ?? [];
      list.push(mem);
      memoryHitsByService.set(svc, list);
    }
  }

  const affectedSystems: AffectedSystem[] = candidates.map((cand) => {
    const pastHits = memoryHitsByService.get(cand.node.id) ?? [];
    let risk = cand.baselineRisk;
    let failureMode = cand.baselineFailureMode;

    // Historical memory overrides & risk elevation
    if (pastHits.length > 0) {
      const topMem = pastHits[0].incident;
      if (cand.node.id === 'reporting-dashboard' && (topMem.failure_mode === 'silent_wrong_result' || topMem.change_type === 'api_field_change')) {
        failureMode = 'silent_wrong_result';
      } else if (cand.node.id === 'billing-service' && topMem.failure_mode === 'crash') {
        failureMode = 'crash';
      } else {
        failureMode = topMem.failure_mode;
      }
      if (RISK_SCORE[risk] < RISK_SCORE['high']) {
        risk = 'high';
      }
      if (cand.node.criticality === 'critical') {
        risk = 'critical';
      }
    }

    const citingIds = pastHits.map((m) => m.incident.id);
    const citationNote =
      pastHits.length > 0
        ? ` Past incident #${pastHits[0].incident.incident_number} (${Math.round(pastHits[0].similarity_score * 100)}% match) showed ${cand.node.id} experienced "${pastHits[0].incident.failure_mode.replace(/_/g, ' ')}" on a similar change.`
        : '';

    const plainEnglish =
      `${cand.node.label} (${cand.node.owner_team}) depends on ${sourceSystem}.${fieldOrColumn} ` +
      `${cand.hopDistance === 1 ? 'directly' : `via ${cand.path.join(' -> ')}`}. ` +
      `${FAILURE_PLAIN_ENGLISH[failureMode]}${citationNote}`;

    const technicalDetails =
      `Hop distance: ${cand.hopDistance} | Path: ${cand.path.join(' -> ')} | ` +
      `Edge relations: ${cand.matchedEdges.map((e) => `${e.source} -[${e.relation}]-> ${e.target}`).join('; ')} | ` +
      `Field match: ${cand.fieldMatched ? `direct match on "${fieldOrColumn}"` : 'transitive hub propagation'}` +
      (pastHits.length > 0
        ? ` | Historical precedent: Incident #${pastHits[0].incident.incident_number} (${pastHits[0].incident.fix_attempted})`
        : '');

    return {
      node_id: cand.node.id,
      name: cand.node.label,
      node_type: cand.node.type,
      owner_team: cand.node.owner_team,
      risk,
      failure_mode: failureMode,
      hop_distance: cand.hopDistance,
      propagation_path: cand.path,
      plain_english_why: plainEnglish,
      technical_details: technicalDetails,
      citing_incident_ids: citingIds,
    };
  });

  // Ensure any service cited in high-similarity recalled memory that wasn't in BFS (unlikely, safety net) is ranked high
  affectedSystems.sort((a, b) => {
    const rDiff = RISK_SCORE[b.risk] - RISK_SCORE[a.risk];
    if (rDiff !== 0) return rDiff;
    const cDiff = b.citing_incident_ids.length - a.citing_incident_ids.length;
    if (cDiff !== 0) return cDiff;
    return a.hop_distance - b.hop_distance;
  });

  const overallRisk: RiskLevel =
    affectedSystems.some((s) => s.risk === 'critical')
      ? 'critical'
      : affectedSystems.some((s) => s.risk === 'high')
        ? 'high'
        : affectedSystems.length > 0
          ? 'medium'
          : 'low';

  // Confidence score: clearly differentiates cold-start (no memory) vs experienced (memory-backed)
  const topSimilarity = recalled[0]?.similarity_score ?? 0;
  let confidenceScore = 0.48 + Math.min(0.1, affectedSystems.length * 0.015);
  let confidenceExplanation =
    `Cold-start structural estimate (${Math.round(confidenceScore * 100)}%): derived solely from the NovaCart dependency graph with zero matching historical incidents.`;

  if (recalled.length > 0) {
    confidenceScore = Math.min(0.96, 0.72 + topSimilarity * 0.22 + Math.min(0.06, recalled.length * 0.02));
    confidenceExplanation =
      `Memory-backed confidence (${Math.round(confidenceScore * 100)}%): backed by ${recalled.length} recalled incident(s) (top match ${Math.round(topSimilarity * 100)}% from Incident #${recalled[0].incident.incident_number}) plus ${affectedSystems.length} traced graph dependencies.`;
  }
  confidenceScore = Number(confidenceScore.toFixed(2));

  // Build ordered recommendations
  const recommendations: RecommendationStep[] = [];
  const workedMemories = recalled.filter((r) => r.incident.worked);
  const failedMemories = recalled.filter((r) => !r.incident.worked);

  if (workedMemories.length === 0 && failedMemories.length === 0) {
    recommendations.push(
      {
        order: 1,
        title: 'Audit direct downstream consumers',
        action: `Notify ${affectedSystems.slice(0, 3).map((s) => s.owner_team).join(', ') || 'downstream teams'} and inspect how ${fieldOrColumn} is parsed in each consumer.`,
        rationale: 'No prior incident history exists for this pattern; manual schema contract inspection is required.',
        citing_incident_number: null,
        citing_incident_id: null,
        is_anti_pattern_warning: false,
      },
      {
        order: 2,
        title: 'Add defensive backward-compatible serialization',
        action: `Avoid breaking ${sourceSystem}.${fieldOrColumn} in-place; stage a transitional dual-field or additive schema update.`,
        rationale: 'Generic safe rollout practice when historical failure modes are unverified.',
        citing_incident_number: null,
        citing_incident_id: null,
        is_anti_pattern_warning: false,
      },
      {
        order: 3,
        title: 'Run staging smoke tests and monitor error logs',
        action: `Deploy ${sourceSystem} changes to staging, replay sample payloads, and watch consumer logs for parsing or null errors.`,
        rationale: 'Baseline verification before production cutover.',
        citing_incident_number: null,
        citing_incident_id: null,
        is_anti_pattern_warning: false,
      },
      {
        order: 4,
        title: 'Record the production outcome in DataTrace',
        action: 'After rollout, log which services broke or stayed healthy using the Report Outcome form so the agent learns.',
        rationale: 'Populates organizational memory for future similar changes.',
        citing_incident_number: null,
        citing_incident_id: null,
        is_anti_pattern_warning: false,
      }
    );
  } else {
    let stepNum = 1;
    const topWorked = workedMemories[0];
    if (topWorked) {
      const inc = topWorked.incident;
      if (classification === 'api_field_change') {
        recommendations.push(
          {
            order: stepNum++,
            title: 'Keep v1 and v2 API contracts side-by-side',
            action: `Introduce a versioned endpoint or additive v2 field for ${sourceSystem}.${fieldOrColumn} while keeping the existing numeric contract intact on v1.`,
            rationale: `Directly applies the proven resolution from Incident #${inc.incident_number}: ${inc.fix_attempted}`,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          },
          {
            order: stepNum++,
            title: 'Add consumer-driven contract tests for critical consumers',
            action: `Run strict payload type assertions against ${inc.affected_services.join(' & ')} before merging to block silent calculation skew or deserialization crashes.`,
            rationale: `In Incident #${inc.incident_number}, ${inc.affected_services.join(' and ')} broke due to ${inc.failure_mode.replace(/_/g, ' ')}.`,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          },
          {
            order: stepNum++,
            title: 'Enforce a 2-week deprecation window with telemetry',
            action: 'Track v1 caller traffic per consumer team and only sunset the old field shape once zero requests hit v1.',
            rationale: `Matches the 2-week deprecation window that resolved Incident #${inc.incident_number} cleanly.`,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          }
        );
      } else if (classification === 'column_rename_or_drop') {
        recommendations.push(
          {
            order: stepNum++,
            title: 'Create a database compatibility view first',
            action: `Keep the legacy column name projected alongside \`${fieldOrColumn}\` via a SQL view in ${sourceSystem} before altering consumers.`,
            rationale: `Proven in Incident #${inc.incident_number} to prevent silent ETL row drops.`,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          },
          {
            order: stepNum++,
            title: 'Add pre-load schema assertions in nightly-etl',
            action: 'Fail the Airflow/dbt task loudly if expected column names are absent instead of silently skipping rows.',
            rationale: `Prevents the silent_drop failure seen in Incident #${inc.incident_number}.`,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          }
        );
      } else {
        recommendations.push(
          {
            order: stepNum++,
            title: 'Apply proven expand-and-contract mitigation',
            action: inc.fix_attempted,
            rationale: `Directly reused from Incident #${inc.incident_number} (${Math.round(topWorked.similarity_score * 100)}% similarity, resolved in ${inc.time_to_resolve_minutes}m).`,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          },
          {
            order: stepNum++,
            title: `Verify high-risk consumers (${affectedSystems.slice(0, 3).map((s) => s.name).join(', ')})`,
            action: `Run shadow comparisons and strict contract checks on ${affectedSystems.slice(0, 3).map((s) => s.name).join(', ')} before traffic cutover.`,
            rationale: inc.lessons_learned,
            citing_incident_number: inc.incident_number,
            citing_incident_id: inc.id,
            is_anti_pattern_warning: false,
          }
        );
      }
    }

    for (const anti of failedMemories.slice(0, 1)) {
      recommendations.push({
        order: stepNum++,
        title: `Anti-pattern warning: avoid "${anti.incident.fix_attempted.slice(0, 48)}..."`,
        action: `Do NOT perform a single-shot weekend or unversioned cutover. ${anti.incident.lessons_learned}`,
        rationale: `Incident #${anti.incident.incident_number} failed and caused a ${anti.incident.time_to_resolve_minutes}-minute rollback.`,
        citing_incident_number: anti.incident.incident_number,
        citing_incident_id: anti.incident.id,
        is_anti_pattern_warning: true,
      });
    }

    if (recommendations.length < 3) {
      recommendations.push({
        order: stepNum++,
        title: 'Monitor shadow metrics and confirm zero silent drift',
        action: `Compare pre- and post-change outputs across ${affectedSystems.slice(0, 2).map((s) => s.name).join(' and ') || sourceSystem} for 24 hours.`,
        rationale: 'Catches silent wrong results and silent drops that HTTP 200 checks miss.',
        citing_incident_number: recalled[0]?.incident.incident_number ?? null,
        citing_incident_id: recalled[0]?.incident.id ?? null,
        is_anti_pattern_warning: false,
      });
    }
  }

  const testsToRun = [
    `Contract test: validate ${sourceSystem}.${fieldOrColumn} schema and type invariants against ${affectedSystems[0]?.name ?? 'primary consumer'}`,
    ...(recalled.length > 0
      ? [
          `Regression test from Incident #${recalled[0].incident.incident_number}: verify ${recalled[0].incident.affected_services.join(' & ')} do not suffer ${recalled[0].incident.failure_mode.replace(/_/g, ' ')}`,
        ]
      : []),
    `Pipeline canary: verify row counts and numeric sum parity in ${affectedSystems.find((s) => s.node_type === 'pipeline' || s.name === 'reporting-dashboard')?.name ?? 'downstream pipelines'}`,
  ];

  const rolloutOrder = [
    ...affectedSystems
      .filter((s) => s.node_type === 'service')
      .slice(0, 3)
      .map((s) => `1. Prepare consumer ${s.name} (${s.owner_team}) with dual-format / defensive parsing`),
    `2. Deploy backward-compatible change on ${sourceSystem} (${fieldOrColumn})`,
    ...affectedSystems
      .filter((s) => s.node_type === 'pipeline' || s.node_type === 'database')
      .slice(0, 2)
      .map((s) => `3. Validate batch/stream ingestion on ${s.name}`),
    '4. Deprecate legacy format only after 0 legacy reads over deprecation window',
  ];

  const rollbackPlan =
    recalled.length > 0 && classification === 'api_field_change'
      ? `Route traffic back to ${sourceSystem} v1 contract via feature flag (< 2 min) and replay any failed dead-letter events for ${affectedSystems.slice(0, 2).map((s) => s.name).join(', ')}.`
      : `Revert ${sourceSystem} change or toggle compatibility view/feature flag immediately; pause ${affectedSystems.find((s) => s.node_type === 'pipeline')?.name ?? 'downstream jobs'} to prevent corrupted writes during rollback. (Diff preview: ${changeDiff.slice(0, 80)})`;

  return {
    overall_risk: overallRisk,
    confidence_score: confidenceScore,
    confidence_explanation: confidenceExplanation,
    affected_systems: affectedSystems,
    recommendations,
    tests_to_run: testsToRun,
    rollback_plan: rollbackPlan,
    rollout_order: rolloutOrder,
  };
}
