import React, { useCallback, useEffect, useState } from 'react';
import {
  Brain,
  GitFork,
  LayoutDashboard,
  Menu,
  PlayCircle,
  SearchCode,
  X,
} from 'lucide-react';
import type {
  AnalysisResult,
  DashboardStats,
  DependencyGraphData,
  HealthResponse,
} from '../shared/types';
import {
  Button,
  DataTraceLogo,
  ToastContainer,
  type ToastMessage,
} from './components/ui/Primitives';
import { api } from './lib/api';
import { AnalyzePage } from './pages/AnalyzePage';
import { DashboardPage } from './pages/DashboardPage';
import { DemoModePage } from './pages/DemoModePage';
import { ImpactMapPage } from './pages/ImpactMapPage';
import { MemoryExplorerPage } from './pages/MemoryExplorerPage';

type NavPage = 'dashboard' | 'analyze' | 'map' | 'memory' | 'demo';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ReactNode }> = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'analyze', label: 'New Analysis', icon: <SearchCode className="w-4 h-4" /> },
  { id: 'map', label: 'Impact Map', icon: <GitFork className="w-4 h-4" /> },
  { id: 'memory', label: 'Memory Explorer', icon: <Brain className="w-4 h-4" /> },
  { id: 'demo', label: 'Demo Mode', icon: <PlayCircle className="w-4 h-4" /> },
];

export default function App() {
  const [page, setPage] = useState<NavPage>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [graphData, setGraphData] = useState<DependencyGraphData | null>(null);
  const [latestAnalysis, setLatestAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (t: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { ...t, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  const loadCoreData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, d, g] = await Promise.all([
        api.getHealth(),
        api.getDashboard(),
        api.getGraph(),
      ]);
      setHealth(h);
      setStats(d);
      setGraphData(g);
      if (d.recent_analyses.length > 0 && !latestAnalysis) {
        setLatestAnalysis(d.recent_analyses[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach DataTrace AI backend.');
    } finally {
      setLoading(false);
    }
  }, [latestAnalysis]);

  useEffect(() => {
    void loadCoreData();
  }, []);

  const handleQuickTrace = async (sourceSystem: string, field: string) => {
    try {
      const res = await api.analyzeChange({
        title: `Simulated change on ${sourceSystem}.${field}`,
        source_system: sourceSystem,
        field_or_column: field,
        change_diff: `Simulated type/contract update on ${sourceSystem}.${field}`,
      });
      setLatestAnalysis(res);
      void loadCoreData();
      addToast({
        tone: res.recalled_incidents.length > 0 ? 'memory' : 'info',
        title: `Traced ${res.affected_systems.length} downstream systems`,
        description: res.memory_banner,
      });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Trace failed',
        description: err instanceof Error ? err.message : 'Error running quick trace.',
      });
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === page)!;

  return (
    <div className="min-h-screen bg-[#F7F3EA] text-[#11241C] flex">
      {/* Desktop Deep Forest Green Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[#1F4234] bg-[#0F291F] text-[#F7F3EA] shrink-0">
        <div className="h-16 px-5 border-b border-[#1F4234] flex items-center gap-3">
          <DataTraceLogo size={30} />
          <span className="font-display text-lg font-semibold tracking-tight text-[#F7F3EA] whitespace-nowrap">
            DataTrace AI
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1.5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#7A1C33] text-[#FFFDF8] shadow-xs'
                    : 'text-[#C8D4CC] hover:text-[#F7F3EA] hover:bg-[#173B2D]'
                }`}
              >
                <span className={active ? 'text-[#F7F3EA]' : 'text-[#9CB2A7]'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1F4234] bg-[#0B2018] space-y-2 text-xs">
          <div className="flex items-center justify-between text-[#B8CBBF]">
            <span>Memory Layer</span>
            <span className="font-mono text-[#D9B166] font-medium">
              {health?.memory_backend === 'hindsight' ? 'Hindsight' : 'LocalMemory'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#B8CBBF]">
            <span>Reasoning</span>
            <span className="font-mono text-[#F7F3EA]">
              {health?.gemini_configured ? 'Gemini' : 'Rules Fallback'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#B8CBBF]">
            <span>Stored Incidents</span>
            <span className="font-mono tabular-nums text-[#F7F3EA] font-semibold">
              {health?.memory_count ?? stats?.memory_count ?? 0}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F291F]/65 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[#0F291F] text-[#F7F3EA] border-r border-[#1F4234] flex flex-col">
            <div className="h-16 px-5 border-b border-[#1F4234] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <DataTraceLogo size={28} />
                <span className="font-display text-lg font-semibold text-[#F7F3EA]">
                  DataTrace AI
                </span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-[#B8CBBF] hover:text-[#F7F3EA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-4 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-[#7A1C33] text-[#FFFDF8]'
                        : 'text-[#C8D4CC] hover:text-[#F7F3EA] hover:bg-[#173B2D]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 md:px-8 border-b border-[#DDD3BE] bg-[#FFFDF8]/90 backdrop-blur-sm flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#52665C] hover:text-[#11241C] hover:bg-[#EFE9DA]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#52665C] hidden sm:inline">NovaCart</span>
              <span className="text-[#C69749] hidden sm:inline font-semibold" aria-hidden="true">/</span>
              <span className="font-semibold text-[#11241C] truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#143D2E]">
              <Brain className="w-3.5 h-3.5 text-[#7A1C33]" aria-hidden="true" />
              {health?.memory_backend === 'hindsight' ? 'Hindsight Active' : 'LocalMemory SQLite'}
            </span>
            <Button size="sm" onClick={() => setPage('analyze')}>
              Analyze Change
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1360px] w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardPage
              stats={stats}
              loading={loading}
              error={error}
              onRetry={() => void loadCoreData()}
              onNavigate={(p) => setPage(p)}
              onSelectAnalysis={(analysis) => {
                setLatestAnalysis(analysis);
                setPage('analyze');
              }}
            />
          )}

          {page === 'analyze' && (
            <AnalyzePage
              graphData={graphData}
              initialAnalysis={latestAnalysis}
              onAnalysisComplete={(res) => {
                setLatestAnalysis(res);
                void loadCoreData();
              }}
              onToast={addToast}
            />
          )}

          {page === 'map' && (
            <ImpactMapPage
              graphData={graphData}
              latestAnalysis={latestAnalysis}
              loading={loading}
              onRunQuickTrace={handleQuickTrace}
            />
          )}

          {page === 'memory' && <MemoryExplorerPage onToast={addToast} />}

          {page === 'demo' && (
            <DemoModePage
              graphData={graphData}
              onToast={addToast}
              onDemoUpdated={() => void loadCoreData()}
            />
          )}
        </main>
      </div>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
