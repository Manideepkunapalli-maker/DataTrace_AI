import type { RecalledMemory } from '../../shared/types';
import type { MemoryProvider } from '../memory/base';
import type { DetectedChange } from './detector';

export interface RecallOutput {
  recalled: RecalledMemory[];
  reflectionSynthesis: string;
  banner: string;
  backend: 'hindsight' | 'local';
}

export async function recallHistoricalIncidents(
  memory: MemoryProvider,
  detected: DetectedChange,
  rawDiff: string,
  skipMemory = false
): Promise<RecallOutput> {
  if (skipMemory) {
    return {
      recalled: [],
      reflectionSynthesis:
        'Memory recall skipped (baseline comparison mode). Relying strictly on structural dependency graph traversal.',
      banner: 'No similar past incidents found.',
      backend: memory.backendName,
    };
  }

  const query = {
    queryText: `${detected.change_summary} ${rawDiff}`,
    sourceSystem: detected.source_system,
    fieldOrColumn: detected.field_or_column,
    changeType: detected.classification,
    limit: 5,
  };

  const recalled = await memory.recall(query);
  const reflection = await memory.reflect(query, recalled);

  const backend = recalled[0]?.source_backend ?? reflection.backend ?? memory.backendName;

  if (recalled.length === 0) {
    return {
      recalled: [],
      reflectionSynthesis: reflection.synthesis,
      banner: 'No similar past incidents found.',
      backend,
    };
  }

  const top = recalled[0];
  return {
    recalled,
    reflectionSynthesis: reflection.synthesis,
    banner: `Recalled ${recalled.length} similar past incident${recalled.length > 1 ? 's' : ''} (top: #${top.incident.incident_number} at ${Math.round(top.similarity_score * 100)}% similarity).`,
    backend,
  };
}
