import { z } from 'zod';

export const ChangeTypeSchema = z.enum([
  'column_type_change',
  'column_rename_or_drop',
  'api_field_change',
  'enum_change',
  'nullability_change',
  'pipeline_schedule_or_format_change',
]);
export type ChangeType = z.infer<typeof ChangeTypeSchema>;

export const RiskLevelSchema = z.enum(['critical', 'high', 'medium', 'low']);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const FailureModeSchema = z.enum([
  'crash',
  'silent_wrong_result',
  'silent_drop',
  'none',
]);
export type FailureMode = z.infer<typeof FailureModeSchema>;

export const NodeTypeSchema = z.enum(['database', 'service', 'api', 'pipeline']);
export type NodeType = z.infer<typeof NodeTypeSchema>;

export const EdgeRelationSchema = z.enum(['reads_from', 'writes_to', 'calls', 'consumes']);
export type EdgeRelation = z.infer<typeof EdgeRelationSchema>;

export const GraphNodeSchema = z.object({
  id: z.string(),
  label: z.string(),
  type: NodeTypeSchema,
  owner_team: z.string(),
  criticality: RiskLevelSchema,
  description: z.string(),
  key_fields: z.array(z.string()).default([]),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;

export const GraphEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  relation: EdgeRelationSchema,
  fields_used: z.array(z.string()).default([]),
  description: z.string().optional(),
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export const DependencyGraphDataSchema = z.object({
  company: z.string(),
  nodes: z.array(GraphNodeSchema),
  edges: z.array(GraphEdgeSchema),
});
export type DependencyGraphData = z.infer<typeof DependencyGraphDataSchema>;

export const MemoryIncidentSchema = z.object({
  id: z.string(),
  incident_number: z.number().int(),
  title: z.string(),
  change_description: z.string(),
  change_type: ChangeTypeSchema,
  source_system: z.string(),
  field_or_column: z.string(),
  affected_services: z.array(z.string()),
  failure_mode: FailureModeSchema,
  fix_attempted: z.string(),
  worked: z.boolean(),
  time_to_resolve_minutes: z.number().int().nonnegative(),
  lessons_learned: z.string(),
  created_at: z.string(),
  tags: z.array(z.string()).default([]),
});
export type MemoryIncident = z.infer<typeof MemoryIncidentSchema>;

export const RecalledMemorySchema = z.object({
  incident: MemoryIncidentSchema,
  similarity_score: z.number().min(0).max(1),
  reused_insight: z.string(),
  source_backend: z.enum(['hindsight', 'local']),
  hindsight_fact_type: z.string().optional(),
});
export type RecalledMemory = z.infer<typeof RecalledMemorySchema>;

export const AffectedSystemSchema = z.object({
  node_id: z.string(),
  name: z.string(),
  node_type: NodeTypeSchema,
  owner_team: z.string(),
  risk: RiskLevelSchema,
  failure_mode: FailureModeSchema,
  hop_distance: z.number().int().nonnegative(),
  propagation_path: z.array(z.string()),
  plain_english_why: z.string(),
  technical_details: z.string(),
  citing_incident_ids: z.array(z.string()),
});
export type AffectedSystem = z.infer<typeof AffectedSystemSchema>;

export const RecommendationStepSchema = z.object({
  order: z.number().int().positive(),
  title: z.string(),
  action: z.string(),
  rationale: z.string(),
  citing_incident_number: z.number().int().nullable(),
  citing_incident_id: z.string().nullable(),
  is_anti_pattern_warning: z.boolean().default(false),
});
export type RecommendationStep = z.infer<typeof RecommendationStepSchema>;

export const AnalyzeChangeRequestSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  source_system: z.string().min(1, 'Source system is required'),
  field_or_column: z.string().min(1).optional(),
  change_diff: z.string().min(5, 'Change diff or description must be at least 5 characters'),
  change_type_hint: ChangeTypeSchema.optional(),
  skip_memory: z.boolean().optional(),
});
export type AnalyzeChangeRequest = z.infer<typeof AnalyzeChangeRequestSchema>;

export const AgentStepTraceSchema = z.object({
  step: z.enum(['detect', 'recall', 'analyze', 'recommend', 'learn']),
  status: z.enum(['completed', 'skipped', 'fallback']),
  duration_ms: z.number().nonnegative(),
  summary: z.string(),
});
export type AgentStepTrace = z.infer<typeof AgentStepTraceSchema>;

export const AnalysisResultSchema = z.object({
  analysis_id: z.string(),
  created_at: z.string(),
  source_system: z.string(),
  field_or_column: z.string(),
  change_summary: z.string(),
  classification: ChangeTypeSchema,
  classification_reasoning: z.string(),
  overall_risk: RiskLevelSchema,
  confidence_score: z.number().min(0).max(1),
  confidence_explanation: z.string(),
  memory_banner: z.string(),
  memory_backend: z.enum(['hindsight', 'local']),
  llm_provider: z.enum(['gemini', 'deterministic_fallback']),
  reflection_synthesis: z.string(),
  recalled_incidents: z.array(RecalledMemorySchema),
  affected_systems: z.array(AffectedSystemSchema),
  recommendations: z.array(RecommendationStepSchema),
  tests_to_run: z.array(z.string()),
  rollback_plan: z.string(),
  rollout_order: z.array(z.string()),
  agent_trace: z.array(AgentStepTraceSchema),
  outcome_recorded: z.boolean().default(false),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

export const ReportOutcomeRequestSchema = z.object({
  analysis_id: z.string().optional(),
  change_description: z.string().min(5),
  change_type: ChangeTypeSchema,
  source_system: z.string().min(1),
  field_or_column: z.string().min(1),
  actually_affected_services: z.array(z.string()).min(1, 'Select at least one affected service'),
  actual_failure_mode: FailureModeSchema,
  fix_attempted: z.string().min(3),
  worked: z.boolean(),
  time_to_resolve_minutes: z.number().int().min(1).max(10080),
  lessons_learned: z.string().min(5),
});
export type ReportOutcomeRequest = z.infer<typeof ReportOutcomeRequestSchema>;

export const ReportOutcomeResponseSchema = z.object({
  incident: MemoryIncidentSchema,
  memory_backend: z.enum(['hindsight', 'local']),
  hindsight_synced: z.boolean(),
  message: z.string(),
});
export type ReportOutcomeResponse = z.infer<typeof ReportOutcomeResponseSchema>;

export const DashboardStatsSchema = z.object({
  total_changes_analyzed: z.number().int(),
  incidents_prevented: z.number().int(),
  memory_count: z.number().int(),
  worked_fix_count: z.number().int(),
  failed_fix_count: z.number().int(),
  avg_confidence: z.number(),
  memory_backend: z.enum(['hindsight', 'local']),
  confidence_trend: z.array(
    z.object({
      label: z.string(),
      confidence: z.number(),
      memories_used: z.number().int(),
    })
  ),
  recent_analyses: z.array(AnalysisResultSchema),
});
export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  memory_backend: z.enum(['hindsight', 'local']),
  configured_memory_backend: z.enum(['hindsight', 'local']),
  hindsight_connected: z.boolean(),
  hindsight_bank_id: z.string(),
  hindsight_error: z.string().nullable(),
  llm_provider: z.enum(['gemini', 'deterministic_fallback']),
  gemini_configured: z.boolean(),
  memory_count: z.number().int(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
