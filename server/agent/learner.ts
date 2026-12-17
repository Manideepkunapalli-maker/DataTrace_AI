import { randomUUID } from 'node:crypto';
import { getDatabase } from '../db/sqlite';
import type {
  MemoryIncident,
  ReportOutcomeRequest,
  ReportOutcomeResponse,
} from '../../shared/types';
import type { MemoryProvider } from '../memory/base';
import type { LocalMemory } from '../memory/localMemory';

export async function recordOutcome(
  memory: MemoryProvider,
  localMirror: LocalMemory,
  req: ReportOutcomeRequest
): Promise<ReportOutcomeResponse> {
  const nextNumber = localMirror.getNextIncidentNumber();
  const isDemo = req.analysis_id?.startsWith('demo-') || req.source_system === 'orders-api';
  const id = isDemo ? `inc-demo-${nextNumber}` : `inc-${randomUUID().slice(0, 8)}`;

  const cleanDesc = req.change_description.trim();
  const prefix = `${req.source_system}.${req.field_or_column}`;
  const title = cleanDesc.toLowerCase().startsWith(req.source_system.toLowerCase())
    ? cleanDesc.slice(0, 96)
    : `${prefix}: ${cleanDesc.slice(0, 72)}`;

  const incident: MemoryIncident = {
    id,
    incident_number: nextNumber,
    title,
    change_description: req.change_description,
    change_type: req.change_type,
    source_system: req.source_system,
    field_or_column: req.field_or_column,
    affected_services: req.actually_affected_services,
    failure_mode: req.actual_failure_mode,
    fix_attempted: req.fix_attempted,
    worked: req.worked,
    time_to_resolve_minutes: req.time_to_resolve_minutes,
    lessons_learned: req.lessons_learned,
    created_at: new Date().toISOString(),
    tags: [req.source_system, req.field_or_column, req.worked ? 'worked' : 'failed'],
  };

  const retainResult = await memory.retain(incident);

  if (req.analysis_id) {
    const db = getDatabase();
    const existing = db
      .prepare('SELECT payload_json FROM analyses WHERE analysis_id = ?')
      .get(req.analysis_id) as { payload_json: string } | undefined;
    if (existing) {
      const parsed = JSON.parse(existing.payload_json) as Record<string, unknown>;
      parsed.outcome_recorded = true;
      db.prepare(
        'UPDATE analyses SET outcome_recorded = 1, payload_json = ? WHERE analysis_id = ?'
      ).run(JSON.stringify(parsed), req.analysis_id);
    }
  }

  return {
    incident,
    memory_backend: retainResult.backend,
    hindsight_synced: retainResult.syncedToHindsight,
    message: retainResult.syncedToHindsight
      ? `Incident #${incident.incident_number} retained in Hindsight and local memory.`
      : `Incident #${incident.incident_number} retained in local memory bank.`,
  };
}
