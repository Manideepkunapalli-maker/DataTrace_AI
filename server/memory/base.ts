import type { ChangeType, MemoryIncident, RecalledMemory } from '../../shared/types';

export interface RecallQuery {
  queryText: string;
  sourceSystem: string;
  fieldOrColumn: string;
  changeType: ChangeType | 'any';
  limit?: number;
}

export interface ReflectResult {
  synthesis: string;
  usedIncidentIds: string[];
  backend: 'hindsight' | 'local';
}

export interface MemoryProvider {
  readonly backendName: 'hindsight' | 'local';
  init(): Promise<void>;
  retain(incident: MemoryIncident): Promise<{ stored: boolean; backend: 'hindsight' | 'local'; syncedToHindsight: boolean }>;
  recall(query: RecallQuery): Promise<RecalledMemory[]>;
  reflect(query: RecallQuery, recalled: RecalledMemory[]): Promise<ReflectResult>;
  listIncidents(filters?: {
    q?: string;
    changeType?: string;
    service?: string;
    worked?: 'all' | 'worked' | 'failed';
  }): Promise<MemoryIncident[]>;
  deleteIncidentsByIds(ids: string[]): Promise<number>;
  resetToSeed(): Promise<MemoryIncident[]>;
  clearDemoRelevantMemories(): Promise<number>;
  health(): Promise<{
    activeBackend: 'hindsight' | 'local';
    hindsightConnected: boolean;
    hindsightError: string | null;
    memoryCount: number;
  }>;
}

export function formatIncidentForHindsight(incident: MemoryIncident): string {
  const outcomeWord = incident.worked ? 'WORKED' : 'FAILED (ANTI-PATTERN)';
  return [
    `Incident #${incident.incident_number}: ${incident.title}`,
    `Source System: ${incident.source_system} | Field/Column: ${incident.field_or_column} | Change Type: ${incident.change_type}`,
    `Change Description: ${incident.change_description}`,
    `Affected Services: ${incident.affected_services.join(', ')}`,
    `Failure Mode: ${incident.failure_mode}`,
    `Fix Attempted (${outcomeWord}, resolved in ${incident.time_to_resolve_minutes}m): ${incident.fix_attempted}`,
    `Lessons Learned: ${incident.lessons_learned}`,
  ].join('\n');
}
