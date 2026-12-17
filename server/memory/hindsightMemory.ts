import { HindsightClient } from '@vectorize-io/hindsight-client';
import type { MemoryIncident, RecalledMemory } from '../../shared/types';
import { formatIncidentForHindsight, type MemoryProvider, type RecallQuery, type ReflectResult } from './base';
import { LocalMemory } from './localMemory';

export class HindsightMemory implements MemoryProvider {
  readonly backendName = 'hindsight' as const;
  private client: HindsightClient | null = null;
  private bankId: string;
  private localMirror: LocalMemory;
  private lastError: string | null = null;
  private connected = false;

  constructor(localMirror?: LocalMemory) {
    this.localMirror = localMirror ?? new LocalMemory();
    this.bankId = process.env.HINDSIGHT_BANK_ID || 'novacart-datatrace';

    const baseUrl = process.env.HINDSIGHT_BASE_URL?.trim();
    const apiKey = process.env.HINDSIGHT_API_KEY?.trim();

    if (baseUrl) {
      this.client = new HindsightClient({
        baseUrl,
        apiKey: apiKey || undefined,
        userAgent: 'datatrace-ai/1.0.0',
        maxAttempts: 2,
      });
    } else {
      this.lastError = 'HINDSIGHT_BASE_URL is not configured; using LocalMemory fallback.';
    }
  }

  async init(): Promise<void> {
    await this.localMirror.init();
    if (!this.client) {
      this.connected = false;
      return;
    }

    try {
      await this.client.createBank(this.bankId, {
        name: 'NovaCart DataTrace Organizational Memory',
        reflectMission:
          'Remember data schema, API contract, and pipeline changes across NovaCart, along with which downstream services broke, failure modes (crash, silent_wrong_result, silent_drop), and which fixes worked or failed.',
        retainMission:
          'Extract source system, changed field/column, change type, affected services, failure mode, fix attempted, outcome (worked/failed), and resolution lessons.',
      });
      this.connected = true;
      this.lastError = null;
    } catch (err) {
      this.connected = false;
      this.lastError = err instanceof Error ? err.message : 'Unable to reach Hindsight server';
    }
  }

  async retain(incident: MemoryIncident): Promise<{ stored: boolean; backend: 'hindsight' | 'local'; syncedToHindsight: boolean }> {
    await this.localMirror.retain(incident);

    if (!this.client) {
      return { stored: true, backend: 'local', syncedToHindsight: false };
    }

    try {
      await this.client.retain(this.bankId, formatIncidentForHindsight(incident), {
        timestamp: incident.created_at,
        context: `DataTrace incident #${incident.incident_number} on ${incident.source_system}.${incident.field_or_column}`,
        documentId: incident.id,
        metadata: {
          incident_id: incident.id,
          incident_number: String(incident.incident_number),
          source_system: incident.source_system,
          field_or_column: incident.field_or_column,
          change_type: incident.change_type,
          failure_mode: incident.failure_mode,
          worked: String(incident.worked),
        },
        tags: [incident.source_system, incident.change_type, incident.worked ? 'worked' : 'failed'],
      });
      this.connected = true;
      this.lastError = null;
      return { stored: true, backend: 'hindsight', syncedToHindsight: true };
    } catch (err) {
      this.connected = false;
      this.lastError = err instanceof Error ? err.message : 'Hindsight retain failed';
      return { stored: true, backend: 'local', syncedToHindsight: false };
    }
  }

  async recall(query: RecallQuery): Promise<RecalledMemory[]> {
    if (!this.client) {
      return this.localMirror.recall(query);
    }

    try {
      const response = await this.client.recall(
        this.bankId,
        `${query.changeType} on ${query.sourceSystem}.${query.fieldOrColumn}: ${query.queryText}`,
        {
          budget: 'mid',
          maxTokens: 2048,
          includeEntities: true,
        }
      );

      this.connected = true;
      this.lastError = null;

      const localIncidents = await this.localMirror.listIncidents();
      const byId = new Map(localIncidents.map((i) => [i.id, i]));
      const results: RecalledMemory[] = [];

      for (const hit of response.results ?? []) {
        const metaId = hit.metadata?.incident_id || hit.document_id;
        const matched = (metaId ? byId.get(metaId) : undefined) ??
          localIncidents.find((i) => hit.text.includes(i.title) || hit.text.includes(`#${i.incident_number}`));

        if (matched) {
          const score = Math.min(0.99, Math.max(0.35, hit.scores?.final ?? 0.78));
          results.push({
            incident: matched,
            similarity_score: Number(score.toFixed(2)),
            reused_insight: matched.worked
              ? `Hindsight recalled proven fix: ${matched.fix_attempted}`
              : `Hindsight warned against anti-pattern: ${matched.fix_attempted}`,
            source_backend: 'hindsight',
            hindsight_fact_type: hit.type ?? 'experience',
          });
        }
      }

      if (results.length > 0) {
        return results.slice(0, query.limit ?? 5);
      }

      // If Hindsight bank hasn't been seeded yet, fall back to local mirror
      return this.localMirror.recall(query);
    } catch (err) {
      this.connected = false;
      this.lastError = err instanceof Error ? err.message : 'Hindsight recall failed';
      return this.localMirror.recall(query);
    }
  }

  async reflect(query: RecallQuery, recalled: RecalledMemory[]): Promise<ReflectResult> {
    if (!this.client || !this.connected) {
      return this.localMirror.reflect(query, recalled);
    }

    try {
      const reflectResp = await this.client.reflect(
        this.bankId,
        `Analyze the downstream risks and best migration strategy for ${query.changeType} on ${query.sourceSystem}.${query.fieldOrColumn}: ${query.queryText}`,
        {
          budget: 'low',
          includeFacts: true,
        }
      );

      return {
        synthesis: reflectResp.text,
        usedIncidentIds: recalled.map((r) => r.incident.id),
        backend: 'hindsight',
      };
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Hindsight reflect failed';
      return this.localMirror.reflect(query, recalled);
    }
  }

  async listIncidents(filters?: {
    q?: string;
    changeType?: string;
    service?: string;
    worked?: 'all' | 'worked' | 'failed';
  }): Promise<MemoryIncident[]> {
    return this.localMirror.listIncidents(filters);
  }

  async deleteIncidentsByIds(ids: string[]): Promise<number> {
    return this.localMirror.deleteIncidentsByIds(ids);
  }

  async resetToSeed(): Promise<MemoryIncident[]> {
    const seeded = await this.localMirror.resetToSeed();
    if (this.client && this.connected) {
      try {
        await this.client.deleteBank(this.bankId).catch(() => {});
        await this.init();
        await this.client.retainBatch(
          this.bankId,
          seeded.map((inc) => ({
            content: formatIncidentForHindsight(inc),
            timestamp: inc.created_at,
            context: `Seed incident #${inc.incident_number}`,
            document_id: inc.id,
            metadata: {
              incident_id: inc.id,
              incident_number: String(inc.incident_number),
              source_system: inc.source_system,
              field_or_column: inc.field_or_column,
              change_type: inc.change_type,
              failure_mode: inc.failure_mode,
              worked: String(inc.worked),
            },
            tags: [inc.source_system, inc.change_type, inc.worked ? 'worked' : 'failed'],
          }))
        );
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Hindsight seed sync failed';
      }
    }
    return seeded;
  }

  async clearDemoRelevantMemories(): Promise<number> {
    return this.localMirror.clearDemoRelevantMemories();
  }

  async health(): Promise<{
    activeBackend: 'hindsight' | 'local';
    hindsightConnected: boolean;
    hindsightError: string | null;
    memoryCount: number;
  }> {
    const localHealth = await this.localMirror.health();
    if (this.client) {
      try {
        await this.client.getVersion();
        this.connected = true;
        this.lastError = null;
      } catch (err) {
        this.connected = false;
        this.lastError = err instanceof Error ? err.message : 'Hindsight unreachable';
      }
    }
    return {
      activeBackend: this.connected ? 'hindsight' : 'local',
      hindsightConnected: this.connected,
      hindsightError: this.lastError,
      memoryCount: localHealth.memoryCount,
    };
  }
}

export function createMemoryProvider(): {
  provider: MemoryProvider;
  localMirror: LocalMemory;
  configuredBackend: 'hindsight' | 'local';
} {
  const localMirror = new LocalMemory();
  const configured = (process.env.MEMORY_BACKEND || 'local').toLowerCase() === 'hindsight'
    ? 'hindsight'
    : 'local';

  if (configured === 'hindsight') {
    return {
      provider: new HindsightMemory(localMirror),
      localMirror,
      configuredBackend: 'hindsight',
    };
  }

  return {
    provider: localMirror,
    localMirror,
    configuredBackend: 'local',
  };
}
