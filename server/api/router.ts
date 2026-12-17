import express, { type Request, type Response } from 'express';
import { ZodError } from 'zod';
import {
  AnalyzeChangeRequestSchema,
  ReportOutcomeRequestSchema,
} from '../../shared/types';
import { recordOutcome } from '../agent/learner';
import type { AgentOrchestrator } from '../agent/orchestrator';
import type { DependencyGraph } from '../graph/dependencyGraph';
import { isGeminiConfigured } from '../llm/geminiClient';
import type { MemoryProvider } from '../memory/base';
import type { LocalMemory } from '../memory/localMemory';

export function createApiRouter(deps: {
  graph: DependencyGraph;
  memory: MemoryProvider;
  localMirror: LocalMemory;
  orchestrator: AgentOrchestrator;
  configuredBackend: 'hindsight' | 'local';
}): express.Router {
  const router = express.Router();

  // CORS for API routes
  router.use((_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (_req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // GET /api/health
  router.get('/health', async (_req: Request, res: Response) => {
    try {
      const memHealth = await deps.memory.health();
      const geminiConfigured = isGeminiConfigured();
      res.json({
        status: 'ok',
        memory_backend: memHealth.activeBackend,
        configured_memory_backend: deps.configuredBackend,
        hindsight_connected: memHealth.hindsightConnected,
        hindsight_bank_id: process.env.HINDSIGHT_BANK_ID || 'novacart-datatrace',
        hindsight_error: memHealth.hindsightError,
        llm_provider: geminiConfigured ? 'gemini' : 'deterministic_fallback',
        gemini_configured: geminiConfigured,
        memory_count: memHealth.memoryCount,
      });
    } catch {
      res.status(500).json({ error: 'Health check failed.' });
    }
  });

  // GET /api/dashboard
  router.get('/dashboard', async (_req: Request, res: Response) => {
    try {
      const stats = await deps.orchestrator.getDashboardStats();
      res.json(stats);
    } catch {
      res.status(500).json({ error: 'Failed to load dashboard telemetry.' });
    }
  });

  // GET /api/graph
  router.get('/graph', (_req: Request, res: Response) => {
    res.json(deps.graph.getGraphData());
  });

  // GET /api/memory
  router.get('/memory', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const changeType = typeof req.query.change_type === 'string' ? req.query.change_type : undefined;
      const service = typeof req.query.service === 'string' ? req.query.service : undefined;
      const workedParam = typeof req.query.worked === 'string' ? req.query.worked : 'all';
      const worked: 'all' | 'worked' | 'failed' =
        workedParam === 'worked' || workedParam === 'failed' ? workedParam : 'all';

      const incidents = await deps.memory.listIncidents({
        q,
        changeType,
        service,
        worked,
      });
      const health = await deps.memory.health();
      res.json({
        incidents,
        total: incidents.length,
        memory_backend: health.activeBackend,
      });
    } catch {
      res.status(500).json({ error: 'Failed to query memory bank.' });
    }
  });

  // POST /api/memory/reflect
  router.post('/memory/reflect', async (req: Request, res: Response) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (question.length < 3) {
        res.status(400).json({ error: 'Provide a reflection question of at least 3 characters.' });
        return;
      }
      const lower = question.toLowerCase();
      const matchedNode = deps.graph.getAllNodeIds().find((id) => lower.includes(id.toLowerCase())) ?? '';
      const knownFields = ['customer_id', 'order_total', 'amount', 'cust_tier', 'loyalty_tier', 'payment_status', 'payload_format'];
      const matchedField = knownFields.find((f) => lower.includes(f)) ?? '';
      const recallQuery = {
        queryText: question,
        sourceSystem: matchedNode,
        fieldOrColumn: matchedField,
        changeType: 'any' as const,
        limit: 4,
      };
      const recalled = await deps.memory.recall(recallQuery);
      const reflected = await deps.memory.reflect(recallQuery, recalled);
      res.json({
        question,
        synthesis: reflected.synthesis,
        backend: reflected.backend,
        recalled,
      });
    } catch {
      res.status(500).json({ error: 'Failed to reflect on organizational memory.' });
    }
  });

  // POST /api/changes/analyze
  router.post('/changes/analyze', async (req: Request, res: Response) => {
    try {
      const parsed = AnalyzeChangeRequestSchema.parse(req.body);
      const validNodes = deps.graph.getAllNodeIds();
      if (!validNodes.includes(parsed.source_system)) {
        res.status(400).json({
          error: `Unknown source_system "${parsed.source_system}". Choose one of: ${validNodes.join(', ')}`,
        });
        return;
      }
      const result = await deps.orchestrator.runAnalysis(parsed);
      res.json(result);
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({
          error: 'Invalid change payload.',
          issues: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }
      res.status(500).json({ error: 'Analysis pipeline encountered an unexpected error.' });
    }
  });

  // POST /api/outcomes
  router.post('/outcomes', async (req: Request, res: Response) => {
    try {
      const parsed = ReportOutcomeRequestSchema.parse(req.body);
      const outcome = await recordOutcome(deps.memory, deps.localMirror, parsed);
      res.status(201).json(outcome);
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({
          error: 'Invalid outcome payload.',
          issues: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }
      res.status(500).json({ error: 'Failed to retain outcome in memory.' });
    }
  });

  // POST /api/demo/reset
  router.post('/demo/reset', async (req: Request, res: Response) => {
    try {
      const mode = req.body?.mode === 'seed' ? 'seed' : 'cold_start';
      const incidents = await deps.memory.resetToSeed();
      let removed = 0;
      if (mode === 'cold_start') {
        removed = await deps.memory.clearDemoRelevantMemories();
      }
      deps.orchestrator.clearAnalyses();
      const remaining = await deps.memory.listIncidents();
      res.json({
        reset: true,
        mode,
        removed_relevant_memories: removed,
        memory_count: remaining.length,
        seeded_total: incidents.length,
      });
    } catch {
      res.status(500).json({ error: 'Failed to reset demo memory.' });
    }
  });

  // POST /api/demo/scenario/:id (1 or 2)
  router.post('/demo/scenario/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    if (id !== '1' && id !== '2') {
      res.status(400).json({ error: 'Scenario ID must be 1 or 2.' });
      return;
    }

    try {
      if (id === '1') {
        // Cold start: clear relevant numeric->string API monetary memories first
        await deps.memory.clearDemoRelevantMemories();
        const analysis = await deps.orchestrator.runAnalysis(
          {
            title: 'orders-api: change order_total from number to formatted string',
            source_system: 'orders-api',
            field_or_column: 'order_total',
            change_type_hint: 'api_field_change',
            change_diff:
              '- "order_total": 4999 (number, integer cents)\n+ "order_total": "49.99" (string, formatted USD)',
          },
          { customAnalysisId: 'demo-scenario-1' }
        );
        res.json({
          scenario: 1,
          label: 'Cold Start (No Relevant Memory)',
          analysis,
        });
        return;
      }

      // Scenario 2: Experienced Agent on payments-api.amount int -> string + parallel without-memory baseline
      const [experiencedAnalysis, withoutMemoryBaseline] = await Promise.all([
        deps.orchestrator.runAnalysis(
          {
            title: 'payments-api: change amount from integer cents to decimal string',
            source_system: 'payments-api',
            field_or_column: 'amount',
            change_type_hint: 'api_field_change',
            change_diff:
              '- "amount": 12950 (integer cents)\n+ "amount": "129.50" (string)',
          },
          { customAnalysisId: 'demo-scenario-2' }
        ),
        deps.orchestrator.runAnalysis(
          {
            title: 'payments-api: change amount from integer cents to decimal string (no memory baseline)',
            source_system: 'payments-api',
            field_or_column: 'amount',
            change_type_hint: 'api_field_change',
            change_diff:
              '- "amount": 12950 (integer cents)\n+ "amount": "129.50" (string)',
            skip_memory: true,
          },
          { customAnalysisId: 'demo-scenario-2-baseline' }
        ),
      ]);

      res.json({
        scenario: 2,
        label: 'Experienced Agent (With Hindsight Memory)',
        analysis: experiencedAnalysis,
        comparison: {
          without_memory: {
            confidence_pct: Math.round(withoutMemoryBaseline.confidence_score * 100),
            recalled_count: 0,
            high_or_critical_count: withoutMemoryBaseline.affected_systems.filter(
              (s) => s.risk === 'critical' || s.risk === 'high'
            ).length,
            top_recommendation: withoutMemoryBaseline.recommendations[0]?.title ?? 'Generic audit',
            strategy_specificity: 'Generic advisory — no precedent cited',
            time_to_insight_label: '~45 min manual investigation',
          },
          with_memory: {
            confidence_pct: Math.round(experiencedAnalysis.confidence_score * 100),
            recalled_count: experiencedAnalysis.recalled_incidents.length,
            high_or_critical_count: experiencedAnalysis.affected_systems.filter(
              (s) => s.risk === 'critical' || s.risk === 'high'
            ).length,
            top_recommendation:
              experiencedAnalysis.recommendations[0]?.title ?? 'Versioned API + contract tests',
            strategy_specificity:
              experiencedAnalysis.recalled_incidents.length > 0
                ? `Cites Incident #${experiencedAnalysis.recalled_incidents[0].incident.incident_number} (${Math.round(experiencedAnalysis.recalled_incidents[0].similarity_score * 100)}% match)`
                : 'Dependency-only',
            time_to_insight_label: '< 2 sec automated recall',
          },
        },
      });
    } catch {
      res.status(500).json({ error: `Failed to execute demo scenario ${id}.` });
    }
  });

  return router;
}
