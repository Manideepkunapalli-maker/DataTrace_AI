import fs from 'node:fs';
import path from 'node:path';
import { getDatabase } from '../db/sqlite';
import type { MemoryIncident, RecalledMemory } from '../../shared/types';
import type { MemoryProvider, RecallQuery, ReflectResult } from './base';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'to', 'from', 'in', 'on', 'of', 'for', 'with',
  'by', 'is', 'was', 'are', 'be', 'as', 'at', 'that', 'this', 'it', 'into',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function buildBigramSet(tokens: string[]): Set<string> {
  const bigrams = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

export function loadSeedHistory(): MemoryIncident[] {
  const seedPath = path.resolve(process.cwd(), 'server', 'seed', 'seed_history.json');
  const raw = fs.readFileSync(seedPath, 'utf-8');
  return JSON.parse(raw) as MemoryIncident[];
}

export class LocalMemory implements MemoryProvider {
  readonly backendName = 'local' as const;

  async init(): Promise<void> {
    const db = getDatabase();
    const row = db.prepare('SELECT COUNT(*) as count FROM incidents').get() as { count: number };
    if (row.count === 0) {
      await this.resetToSeed();
    }
  }

  async retain(incident: MemoryIncident): Promise<{ stored: boolean; backend: 'local'; syncedToHindsight: boolean }> {
    const db = getDatabase();
    db.prepare(`
      INSERT OR REPLACE INTO incidents (
        id, incident_number, title, change_description, change_type, source_system,
        field_or_column, affected_services_json, failure_mode, fix_attempted,
        worked, time_to_resolve_minutes, lessons_learned, created_at, tags_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      incident.id,
      incident.incident_number,
      incident.title,
      incident.change_description,
      incident.change_type,
      incident.source_system,
      incident.field_or_column,
      JSON.stringify(incident.affected_services),
      incident.failure_mode,
      incident.fix_attempted,
      incident.worked ? 1 : 0,
      incident.time_to_resolve_minutes,
      incident.lessons_learned,
      incident.created_at,
      JSON.stringify(incident.tags)
    );
    return { stored: true, backend: 'local', syncedToHindsight: false };
  }

  async recall(query: RecallQuery): Promise<RecalledMemory[]> {
    const incidents = await this.listIncidents();
    if (incidents.length === 0) return [];

    const typeClause = query.changeType === 'any' ? '' : query.changeType;
    const queryTokens = tokenize(
      `${query.queryText} ${query.sourceSystem} ${query.fieldOrColumn} ${typeClause}`
    );
    const querySet = new Set(queryTokens);
    const queryBigrams = buildBigramSet(queryTokens);

    const scored: RecalledMemory[] = [];
    for (const inc of incidents) {
      const incText = [
        inc.title,
        inc.change_description,
        inc.source_system,
        inc.field_or_column,
        inc.change_type,
        inc.affected_services.join(' '),
        inc.fix_attempted,
        inc.lessons_learned,
        inc.tags.join(' '),
      ].join(' ');
      const incTokens = tokenize(incText);
      const incSet = new Set(incTokens);
      const incBigrams = buildBigramSet(incTokens);

      let tokenHits = 0;
      for (const tok of querySet) {
        if (incSet.has(tok)) tokenHits += 1;
      }
      const tokenOverlap = querySet.size > 0 ? tokenHits / Math.sqrt(querySet.size * incSet.size) : 0;

      let bigramHits = 0;
      for (const bg of queryBigrams) {
        if (incBigrams.has(bg)) bigramHits += 1;
      }
      const bigramScore = queryBigrams.size > 0 ? bigramHits / Math.max(1, queryBigrams.size) : 0;

      // Structural similarity boosts
      let structuralBoost = 0;
      if (query.changeType !== 'any' && inc.change_type === query.changeType) structuralBoost += 0.22;
      if (inc.source_system.toLowerCase() === query.sourceSystem.toLowerCase()) structuralBoost += 0.18;
      if (
        query.fieldOrColumn &&
        inc.field_or_column.toLowerCase() === query.fieldOrColumn.toLowerCase()
      ) {
        structuralBoost += 0.20;
      }
      // Semantic monetary field equivalence (order_total <-> amount)
      const moneyFields = new Set(['amount', 'order_total', 'total_amount', 'price']);
      if (
        moneyFields.has(query.fieldOrColumn.toLowerCase()) &&
        moneyFields.has(inc.field_or_column.toLowerCase())
      ) {
        structuralBoost += 0.20;
      }
      // Numeric->string equivalence boost
      const qLower = query.queryText.toLowerCase();
      const iLower = incText.toLowerCase();
      const bothNumToString =
        (qLower.includes('string') && (qLower.includes('number') || qLower.includes('int') || qLower.includes('integer'))) &&
        (iLower.includes('string') && (iLower.includes('int') || iLower.includes('integer') || iLower.includes('number') || iLower.includes('cents')));
      if (bothNumToString) structuralBoost += 0.16;

      const rawScore = Math.min(0.99, tokenOverlap * 0.55 + bigramScore * 0.15 + structuralBoost);
      const minThreshold =
        query.changeType === 'any'
          ? 0.14
          : query.sourceSystem || query.fieldOrColumn
            ? 0.30
            : 0.12;
      if (rawScore >= minThreshold) {
        const reusedInsight = inc.worked
          ? `Reused proven strategy (${inc.time_to_resolve_minutes}m fix): ${inc.fix_attempted}`
          : `Avoided anti-pattern: ${inc.fix_attempted} — ${inc.lessons_learned}`;

        scored.push({
          incident: inc,
          similarity_score: Number(rawScore.toFixed(2)),
          reused_insight: reusedInsight,
          source_backend: 'local',
        });
      }
    }

    scored.sort((a, b) => b.similarity_score - a.similarity_score);
    return scored.slice(0, query.limit ?? 5);
  }

  async reflect(query: RecallQuery, recalled: RecalledMemory[]): Promise<ReflectResult> {
    if (recalled.length === 0) {
      const target =
        query.sourceSystem && query.fieldOrColumn
          ? `${query.sourceSystem}.${query.fieldOrColumn}`
          : query.sourceSystem || query.fieldOrColumn || `"${query.queryText}"`;
      return {
        synthesis: `No historical incidents matched ${target} (${query.changeType}). Falling back to structural dependency graph analysis only.`,
        usedIncidentIds: [],
        backend: 'local',
      };
    }

    const worked = recalled.filter((r) => r.incident.worked);
    const failed = recalled.filter((r) => !r.incident.worked);
    const parts: string[] = [];

    if (worked.length > 0) {
      const top = worked[0].incident;
      const scopeLabel =
        query.changeType === 'any' ? 'similar changes' : `changes of type ${query.changeType}`;
      parts.push(
        `Based on ${worked.length} matching precedent(s) (top: Incident #${top.incident_number} "${top.title}"), ${scopeLabel} frequently trigger ${top.failure_mode.replace(/_/g, ' ')} in ${top.affected_services.join(', ')}. Proven mitigation: ${top.fix_attempted}`
      );
    }
    if (failed.length > 0) {
      const anti = failed[0].incident;
      parts.push(
        `Warning from Incident #${anti.incident_number}: avoid "${anti.fix_attempted}" (${anti.lessons_learned}).`
      );
    }

    return {
      synthesis: parts.join(' '),
      usedIncidentIds: recalled.map((r) => r.incident.id),
      backend: 'local',
    };
  }

  async listIncidents(filters?: {
    q?: string;
    changeType?: string;
    service?: string;
    worked?: 'all' | 'worked' | 'failed';
  }): Promise<MemoryIncident[]> {
    const db = getDatabase();
    const rows = db
      .prepare('SELECT * FROM incidents ORDER BY incident_number DESC')
      .all() as Array<Record<string, unknown>>;

    let list: MemoryIncident[] = rows.map((r) => ({
      id: String(r.id),
      incident_number: Number(r.incident_number),
      title: String(r.title),
      change_description: String(r.change_description),
      change_type: String(r.change_type) as MemoryIncident['change_type'],
      source_system: String(r.source_system),
      field_or_column: String(r.field_or_column),
      affected_services: JSON.parse(String(r.affected_services_json)) as string[],
      failure_mode: String(r.failure_mode) as MemoryIncident['failure_mode'],
      fix_attempted: String(r.fix_attempted),
      worked: Number(r.worked) === 1,
      time_to_resolve_minutes: Number(r.time_to_resolve_minutes),
      lessons_learned: String(r.lessons_learned),
      created_at: String(r.created_at),
      tags: JSON.parse(String(r.tags_json)) as string[],
    }));

    if (filters?.changeType && filters.changeType !== 'all') {
      list = list.filter((i) => i.change_type === filters.changeType);
    }
    if (filters?.service && filters.service !== 'all') {
      list = list.filter(
        (i) =>
          i.source_system === filters.service ||
          i.affected_services.includes(filters.service!)
      );
    }
    if (filters?.worked === 'worked') {
      list = list.filter((i) => i.worked);
    } else if (filters?.worked === 'failed') {
      list = list.filter((i) => !i.worked);
    }
    if (filters?.q && filters.q.trim()) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.change_description.toLowerCase().includes(q) ||
          i.source_system.toLowerCase().includes(q) ||
          i.field_or_column.toLowerCase().includes(q) ||
          i.lessons_learned.toLowerCase().includes(q) ||
          i.affected_services.some((s) => s.toLowerCase().includes(q))
      );
    }

    return list;
  }

  async deleteIncidentsByIds(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const db = getDatabase();
    const placeholders = ids.map(() => '?').join(',');
    const res = db.prepare(`DELETE FROM incidents WHERE id IN (${placeholders})`).run(...ids);
    return Number(res.changes ?? 0);
  }

  async resetToSeed(): Promise<MemoryIncident[]> {
    const db = getDatabase();
    db.exec('DELETE FROM incidents');
    const seed = loadSeedHistory();
    for (const inc of seed) {
      await this.retain(inc);
    }
    return this.listIncidents();
  }

  async clearDemoRelevantMemories(): Promise<number> {
    const db = getDatabase();
    // Remove numeric->string API monetary field memories (seed inc-001 and any demo-created incidents)
    // so Scenario 1 experiences a genuine cold start with zero relevant memory!
    const all = await this.listIncidents();
    const toRemove = all.filter(
      (inc) =>
        inc.id === 'inc-001' ||
        inc.id.startsWith('inc-demo-') ||
        (inc.change_type === 'api_field_change' &&
          ['amount', 'order_total', 'total_amount'].includes(inc.field_or_column.toLowerCase()))
    );
    const ids = toRemove.map((i) => i.id);
    if (ids.length === 0) return 0;
    const placeholders = ids.map(() => '?').join(',');
    const res = db.prepare(`DELETE FROM incidents WHERE id IN (${placeholders})`).run(...ids);
    return Number(res.changes ?? 0);
  }

  getNextIncidentNumber(): number {
    const db = getDatabase();
    const row = db
      .prepare('SELECT COALESCE(MAX(incident_number), 0) as max_num FROM incidents')
      .get() as { max_num: number };
    return Number(row.max_num) + 1;
  }

  async health(): Promise<{
    activeBackend: 'local';
    hindsightConnected: boolean;
    hindsightError: string | null;
    memoryCount: number;
  }> {
    const db = getDatabase();
    const row = db.prepare('SELECT COUNT(*) as count FROM incidents').get() as { count: number };
    return {
      activeBackend: 'local',
      hindsightConnected: false,
      hindsightError: null,
      memoryCount: Number(row.count),
    };
  }
}
