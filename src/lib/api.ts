import type {
  AnalysisResult,
  AnalyzeChangeRequest,
  DashboardStats,
  DependencyGraphData,
  HealthResponse,
  MemoryIncident,
  ReportOutcomeRequest,
  ReportOutcomeResponse,
} from '../../shared/types';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public issues?: string[]
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.error || `Request failed with status ${res.status}`,
      res.status,
      data.issues
    );
  }
  return data as T;
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),

  getDashboard: () => requestJson<DashboardStats>('/api/dashboard'),

  getGraph: () => requestJson<DependencyGraphData>('/api/graph'),

  getMemory: (params?: {
    q?: string;
    change_type?: string;
    service?: string;
    worked?: 'all' | 'worked' | 'failed';
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.change_type && params.change_type !== 'all') sp.set('change_type', params.change_type);
    if (params?.service && params.service !== 'all') sp.set('service', params.service);
    if (params?.worked && params.worked !== 'all') sp.set('worked', params.worked);
    const qs = sp.toString();
    return requestJson<{
      incidents: MemoryIncident[];
      total: number;
      memory_backend: 'hindsight' | 'local';
    }>(`/api/memory${qs ? `?${qs}` : ''}`);
  },

  reflectMemory: (question: string) =>
    requestJson<{
      question: string;
      synthesis: string;
      backend: 'hindsight' | 'local';
      recalled: AnalysisResult['recalled_incidents'];
    }>('/api/memory/reflect', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  analyzeChange: (payload: AnalyzeChangeRequest) =>
    requestJson<AnalysisResult>('/api/changes/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reportOutcome: (payload: ReportOutcomeRequest) =>
    requestJson<ReportOutcomeResponse>('/api/outcomes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetDemo: (mode: 'cold_start' | 'seed' = 'cold_start') =>
    requestJson<{
      reset: boolean;
      mode: string;
      removed_relevant_memories: number;
      memory_count: number;
    }>('/api/demo/reset', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  runDemoScenario1: () =>
    requestJson<{
      scenario: 1;
      label: string;
      analysis: AnalysisResult;
    }>('/api/demo/scenario/1', { method: 'POST' }),

  runDemoScenario2: () =>
    requestJson<{
      scenario: 2;
      label: string;
      analysis: AnalysisResult;
      comparison: {
        without_memory: {
          confidence_pct: number;
          recalled_count: number;
          high_or_critical_count: number;
          top_recommendation: string;
          strategy_specificity: string;
          time_to_insight_label: string;
        };
        with_memory: {
          confidence_pct: number;
          recalled_count: number;
          high_or_critical_count: number;
          top_recommendation: string;
          strategy_specificity: string;
          time_to_insight_label: string;
        };
      };
    }>('/api/demo/scenario/2', { method: 'POST' }),
};
