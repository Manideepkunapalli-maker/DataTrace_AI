import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  ArrowRight,
  Brain,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Filter,
  GitBranch,
  Globe,
  Maximize2,
  Play,
  Search,
  X,
} from 'lucide-react';
import type {
  AffectedSystem,
  DependencyGraphData,
  FailureMode,
  GraphNode,
  RecalledMemory,
  RiskLevel,
} from '../../shared/types';
import {
  computeArchitecturalPosition,
  computeNodeLineage,
  filterMapNodes,
  summarizeBlastRadius,
} from '../utils/graphMap';
import { Badge, Button, FailureModeBadge, RiskBadge } from './ui/Primitives';

interface SystemNodeData extends Record<string, unknown> {
  graphNode: GraphNode;
  affected?: AffectedSystem;
  isSource: boolean;
  isSelected: boolean;
  isHighlightedLineage: boolean;
  isDimmed: boolean;
}

interface DataFlowEdgeData extends Record<string, unknown> {
  relation: string;
  fieldsUsed: string[];
  description?: string;
  isImpacted: boolean;
  isLineageHighlighted: boolean;
  isDimmed: boolean;
  strokeColor: string;
}

const RISK_HEX: Record<RiskLevel, string> = {
  critical: '#8E1733',
  high: '#A64B14',
  medium: '#9E7428',
  low: '#145C3E',
};

const CANVAS_EDGE_RISK_HEX: Record<RiskLevel, string> = {
  critical: '#F0647D',
  high: '#F2995A',
  medium: '#E4BE64',
  low: '#56C994',
};

const TYPE_ACCENT_HEX: Record<GraphNode['type'], string> = {
  database: '#145C3E',
  api: '#7A1C33',
  pipeline: '#A67C2E',
  service: '#285443',
};

const FAILURE_SHORT: Record<FailureMode, string> = {
  crash: 'Service Crash',
  silent_wrong_result: 'Silent Wrong Result',
  silent_drop: 'Silent Drop',
  none: 'Nominal',
};

function NodeTypeIcon({ type, isSource }: { type: GraphNode['type']; isSource: boolean }) {
  const cls = isSource ? 'text-[#F7F3EA]' : undefined;
  switch (type) {
    case 'database':
      return <Database className={`w-4 h-4 shrink-0 ${cls ?? 'text-[#145C3E]'}`} aria-hidden="true" />;
    case 'api':
      return <Globe className={`w-4 h-4 shrink-0 ${cls ?? 'text-[#7A1C33]'}`} aria-hidden="true" />;
    case 'pipeline':
      return <GitBranch className={`w-4 h-4 shrink-0 ${cls ?? 'text-[#855F0D]'}`} aria-hidden="true" />;
    case 'service':
    default:
      return <Cpu className={`w-4 h-4 shrink-0 ${cls ?? 'text-[#173B2D]'}`} aria-hidden="true" />;
  }
}

function SystemNodeCard({ data }: NodeProps<Node<SystemNodeData>>) {
  const { graphNode, affected, isSource, isSelected, isHighlightedLineage, isDimmed } = data;
  const topBarColor = isSource
    ? '#D9B166'
    : affected
      ? RISK_HEX[affected.risk]
      : TYPE_ACCENT_HEX[graphNode.type];

  const previewFields = graphNode.key_fields.slice(0, 2);
  const extraCount = Math.max(0, graphNode.key_fields.length - previewFields.length);

  return (
    <div
      className={`w-[232px] rounded-xl border text-left transition-all duration-150 ${
        isDimmed ? 'opacity-30' : 'opacity-100 hover:-translate-y-0.5'
      } ${
        isSource
          ? 'bg-gradient-to-br from-[#8E1F3A] to-[#681428] text-[#FFFDF8] border-[#D9B166] shadow-[0_10px_28px_rgba(6,18,13,0.55)]'
          : affected
            ? 'bg-[#FFFDF8] text-[#11241C] border-[#CFC3AC] shadow-[0_10px_24px_rgba(6,18,13,0.42)]'
            : 'bg-[#F7F3EA] text-[#11241C] border-[#CFC3AC] shadow-[0_6px_16px_rgba(6,18,13,0.3)]'
      } ${
        isSelected
          ? 'ring-2 ring-[#D9B166] ring-offset-2 ring-offset-[#0F291F]'
          : isHighlightedLineage && !isSource
            ? 'ring-1 ring-[#D9B166]/80'
            : ''
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !bg-[#D9B166] !border-2 !border-[#0F291F]"
      />

      {/* Architectural Semantic Top Bar */}
      <div
        className="h-1 w-full rounded-t-[11px]"
        style={{ backgroundColor: topBarColor }}
      />

      <div className="px-3.5 py-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <NodeTypeIcon type={graphNode.type} isSource={isSource} />
            <span
              className={`font-mono text-xs font-bold truncate ${
                isSource ? 'text-[#FFFDF8]' : 'text-[#11241C]'
              }`}
            >
              {graphNode.label}
            </span>
          </div>

          {isSource ? (
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F4D896] whitespace-nowrap shrink-0">
              Origin
            </span>
          ) : affected ? (
            <span
              className="text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 capitalize"
              style={{ color: RISK_HEX[affected.risk] }}
            >
              {affected.risk}
            </span>
          ) : (
            <span className="text-[10px] text-[#52665C] capitalize whitespace-nowrap shrink-0">
              {graphNode.type}
            </span>
          )}
        </div>

        <div
          className={`flex items-center justify-between gap-2 text-[11px] ${
            isSource ? 'text-[#F7F3EA]/80' : 'text-[#52665C]'
          }`}
        >
          <span className="truncate">{graphNode.owner_team}</span>
          {affected && !isSource && (
            <span className="font-mono text-[10px] font-semibold text-[#11241C] whitespace-nowrap shrink-0 tabular-nums">
              Hop {affected.hop_distance}
            </span>
          )}
        </div>

        {/* Failure Mode or Schema Preview */}
        <div
          className={`pt-1.5 border-t flex items-center justify-between gap-2 text-[10px] ${
            isSource
              ? 'border-[#FFFDF8]/15 text-[#F4D896]'
              : 'border-[#E2D9C5] text-[#52665C]'
          }`}
        >
          {affected && !isSource ? (
            <span className="font-semibold text-[#7A1C33] truncate">
              {FAILURE_SHORT[affected.failure_mode]}
            </span>
          ) : (
            <span className="font-mono truncate">
              {previewFields.join(' · ')}
              {extraCount > 0 ? ` +${extraCount}` : ''}
            </span>
          )}
          <span className="font-mono uppercase tracking-wider text-[9px] opacity-75 shrink-0">
            {graphNode.type}
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !bg-[#7A1C33] !border-2 !border-[#FFFDF8]"
      />
    </div>
  );
}

function DataFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<Edge<DataFlowEdgeData>>) {
  const [hovered, setHovered] = useState(false);
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isImpacted = data?.isImpacted ?? false;
  const isLineageHighlighted = data?.isLineageHighlighted ?? false;
  const isDimmed = data?.isDimmed ?? false;
  const strokeColor = data?.strokeColor ?? '#356854';
  const showLabel = isImpacted || isLineageHighlighted || hovered;

  const fieldHint = (data?.fieldsUsed ?? []).slice(0, 2).join(', ');
  const labelText = fieldHint
    ? `${data?.relation?.replace(/_/g, ' ') ?? ''} · ${fieldHint}`
    : data?.relation?.replace(/_/g, ' ') ?? '';

  return (
    <>
      {(isImpacted || isLineageHighlighted || hovered) && (
        <path
          d={edgePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth={8}
          strokeOpacity={isDimmed ? 0.04 : 0.18}
          className="pointer-events-none"
        />
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth: isImpacted ? 2.5 : isLineageHighlighted || hovered ? 2 : 1.35,
          strokeOpacity: isDimmed ? 0.16 : isImpacted || isLineageHighlighted || hovered ? 0.95 : 0.55,
          transition: 'stroke-opacity 150ms ease, stroke-width 150ms ease',
        }}
      />

      {/* Wide invisible hit target for easy edge hovering */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={16}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />

      {/* Animated data packet bead on impacted paths */}
      {isImpacted && !isDimmed && (
        <circle r="3.6" fill="#FFFDF8" stroke={strokeColor} strokeWidth="1.5">
          <animateMotion dur="2.2s" repeatCount="indefinite" path={edgePath} />
        </circle>
      )}

      {showLabel && !isDimmed && labelText && (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
            className="pointer-events-none nodrag nopan absolute rounded-md border border-[#285443] bg-[#0B1F17]/95 px-2 py-0.5 text-[10px] font-mono text-[#F7F3EA] shadow-sm whitespace-nowrap"
          >
            {labelText}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = {
  systemNode: SystemNodeCard,
};

const edgeTypes = {
  dataFlow: DataFlowEdge,
};

function ViewportController({
  triggerKey,
  focusNodeId,
  fitNonce,
}: {
  triggerKey: string;
  focusNodeId: string | null;
  fitNonce: number;
}) {
  const { fitView } = useReactFlow();
  const prevFitNonce = useRef(fitNonce);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fitView({ padding: 0.24, duration: 260 });
    }, 60);
    return () => window.clearTimeout(id);
  }, [fitView, triggerKey]);

  useEffect(() => {
    if (prevFitNonce.current !== fitNonce) {
      prevFitNonce.current = fitNonce;
      const id = window.setTimeout(() => {
        void fitView({
          nodes: focusNodeId ? [{ id: focusNodeId }] : undefined,
          padding: focusNodeId ? 0.85 : 0.24,
          duration: 320,
        });
      }, 40);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [fitView, fitNonce, focusNodeId]);

  return null;
}

export function ImpactMap({
  graphData,
  sourceSystem,
  affectedSystems = [],
  recalledIncidents = [],
  heightClass = 'h-[560px]',
  onSimulateNode,
}: {
  graphData: DependencyGraphData;
  sourceSystem?: string;
  affectedSystems?: AffectedSystem[];
  recalledIncidents?: RecalledMemory[];
  heightClass?: string;
  onSimulateNode?: (nodeId: string) => void;
}) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    affectedSystems[0]?.node_id ?? sourceSystem ?? null
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [techExpanded, setTechExpanded] = useState(false);
  const [impactedOnly, setImpactedOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | GraphNode['type']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [fitNonce, setFitNonce] = useState(0);
  const [panTargetId, setPanTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (affectedSystems.length > 0) {
      setSelectedNodeId(affectedSystems[0].node_id);
    } else if (sourceSystem) {
      setSelectedNodeId(sourceSystem);
    }
  }, [sourceSystem, affectedSystems]);

  const affectedMap = useMemo(
    () => new Map(affectedSystems.map((s) => [s.node_id, s])),
    [affectedSystems]
  );

  const impactedNodeSet = useMemo(() => {
    const set = new Set<string>();
    if (sourceSystem) set.add(sourceSystem);
    for (const sys of affectedSystems) set.add(sys.node_id);
    return set;
  }, [sourceSystem, affectedSystems]);

  const impactedEdgeSet = useMemo(() => {
    const set = new Set<string>();
    for (const sys of affectedSystems) {
      for (let i = 0; i < sys.propagation_path.length - 1; i++) {
        set.add(`${sys.propagation_path[i]}->${sys.propagation_path[i + 1]}`);
      }
    }
    return set;
  }, [affectedSystems]);

  const activeFocusId = hoveredNodeId ?? selectedNodeId;
  const lineage = useMemo(
    () => computeNodeLineage(graphData, activeFocusId),
    [graphData, activeFocusId]
  );
  const selectedLineage = useMemo(
    () => computeNodeLineage(graphData, selectedNodeId),
    [graphData, selectedNodeId]
  );

  const visibleGraphNodes = useMemo(
    () =>
      filterMapNodes(graphData.nodes, {
        typeFilter,
        searchQuery,
        impactedOnly,
        impactedNodeIds: impactedNodeSet,
      }),
    [graphData.nodes, typeFilter, searchQuery, impactedOnly, impactedNodeSet]
  );

  const blastSummary = useMemo(
    () => summarizeBlastRadius(affectedSystems),
    [affectedSystems]
  );

  const hasLineageSpotlight = Boolean(hoveredNodeId);

  const nodes: Node<SystemNodeData>[] = useMemo(() => {
    return visibleGraphNodes.map((gNode, idx) => {
      const isLineageHit = lineage.activeNodeIds.has(gNode.id);
      return {
        id: gNode.id,
        type: 'systemNode',
        position: computeArchitecturalPosition(gNode, idx),
        data: {
          graphNode: gNode,
          affected: affectedMap.get(gNode.id),
          isSource: sourceSystem === gNode.id,
          isSelected: selectedNodeId === gNode.id,
          isHighlightedLineage: Boolean(activeFocusId) && isLineageHit,
          isDimmed: hasLineageSpotlight && !isLineageHit,
        },
      };
    });
  }, [
    visibleGraphNodes,
    affectedMap,
    sourceSystem,
    selectedNodeId,
    activeFocusId,
    lineage.activeNodeIds,
    hasLineageSpotlight,
  ]);

  const edges: Edge<DataFlowEdgeData>[] = useMemo(() => {
    const visibleIds = new Set(visibleGraphNodes.map((n) => n.id));
    return graphData.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((gEdge) => {
        const key = `${gEdge.source}->${gEdge.target}`;
        const isImpacted = impactedEdgeSet.has(key);
        const isLineageHighlighted = lineage.activeEdgeIds.has(gEdge.id);
        const targetAffected = affectedMap.get(gEdge.target);

        const strokeColor =
          isImpacted && targetAffected
            ? CANVAS_EDGE_RISK_HEX[targetAffected.risk]
            : isImpacted
              ? '#F0647D'
              : isLineageHighlighted
                ? '#D9B166'
                : '#3A725C';

        return {
          id: gEdge.id,
          type: 'dataFlow',
          source: gEdge.source,
          target: gEdge.target,
          data: {
            relation: gEdge.relation,
            fieldsUsed: gEdge.fields_used,
            description: gEdge.description,
            isImpacted,
            isLineageHighlighted,
            isDimmed: hasLineageSpotlight && !isLineageHighlighted,
            strokeColor,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: strokeColor,
            width: 18,
            height: 18,
          },
        };
      });
  }, [
    visibleGraphNodes,
    graphData.edges,
    impactedEdgeSet,
    lineage.activeEdgeIds,
    affectedMap,
    hasLineageSpotlight,
  ]);

  const selectedGraphNode = graphData.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedAffected = selectedNodeId ? affectedMap.get(selectedNodeId) ?? null : null;
  const citedMemories = useMemo(() => {
    if (!selectedAffected) return [];
    const citeSet = new Set(selectedAffected.citing_incident_ids);
    return recalledIncidents.filter((m) => citeSet.has(m.incident.id));
  }, [selectedAffected, recalledIncidents]);

  const jumpToNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setTechExpanded(false);
    setPanTargetId(nodeId);
    setFitNonce((n) => n + 1);
  };

  const resetFullView = () => {
    setPanTargetId(null);
    setFitNonce((n) => n + 1);
  };

  const typeCounts = useMemo(() => {
    const counts: Record<'all' | GraphNode['type'], number> = {
      all: graphData.nodes.length,
      database: 0,
      api: 0,
      pipeline: 0,
      service: 0,
    };
    for (const n of graphData.nodes) {
      counts[n.type] += 1;
    }
    return counts;
  }, [graphData.nodes]);

  const filterTabs: Array<{ id: 'all' | GraphNode['type']; label: string }> = [
    { id: 'all', label: `All (${typeCounts.all})` },
    { id: 'database', label: `Databases (${typeCounts.database})` },
    { id: 'api', label: `APIs (${typeCounts.api})` },
    { id: 'pipeline', label: `Pipelines (${typeCounts.pipeline})` },
    { id: 'service', label: `Services (${typeCounts.service})` },
  ];

  return (
    <div className="space-y-3">
      {/* Interactive Topology Filter & Search Toolbar (Zero Overlap with Graph) */}
      <div className="rounded-xl border border-[#DDD3BE] bg-[#FFFDF8] p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EFE9DA] border border-[#DDD3BE]">
          {filterTabs.map((tab) => {
            const active = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F291F] text-[#F7F3EA]'
                    : 'text-[#52665C] hover:text-[#11241C]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-[#52665C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search systems or tracked fields"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find node or field..."
              className="w-full bg-[#F7F3EA] border border-[#D6CCB6] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#11241C] placeholder:text-[#6B7E74] focus:outline-none focus:border-[#7A1C33]"
            />
          </div>

          {affectedSystems.length > 0 && (
            <button
              type="button"
              onClick={() => setImpactedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                impactedOnly
                  ? 'bg-[#7A1C33] text-[#FFFDF8] border-[#5C1224]'
                  : 'bg-[#F7F3EA] text-[#11241C] border-[#D6CCB6] hover:border-[#7A1C33]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{impactedOnly ? 'Showing Blast Radius' : 'Isolate Blast Radius'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={resetFullView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D6CCB6] bg-[#F7F3EA] text-[#11241C] hover:bg-[#EFE9DA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Fit View</span>
          </button>
        </div>
      </div>

      {/* Main Deep Forest Cartography Stage + Inspector Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div
          className={`${
            selectedGraphNode ? 'lg:col-span-8' : 'lg:col-span-12'
          } min-w-0 ${heightClass} rounded-xl border border-[#234D3C] bg-gradient-to-br from-[#091B14] via-[#0F291F] to-[#133226] shadow-[0_14px_34px_-12px_rgba(9,27,20,0.55)] overflow-hidden relative`}
          data-testid="impact-map-canvas"
        >
          {/* Quiet Architectural Legend (Bottom-Left) */}
          <div className="absolute bottom-3 left-14 z-10 hidden sm:flex flex-wrap items-center gap-3 rounded-lg border border-[#285443] bg-[#0A1D15]/92 px-3 py-1.5 text-[11px] text-[#D6DDD6] pointer-events-none">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F0647D]">
              Critical
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F2995A]">
              High
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#E4BE64]">
              Medium
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#56C994]">
              Low
            </span>
            {blastSummary.total > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#F7F3EA] tabular-nums">
                  {blastSummary.total} impacted
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-[#9CB2A7]">Hover node to trace chain</span>
          </div>

          {nodes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
              <p className="font-display text-lg text-[#F7F3EA]">
                No systems match &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="text-xs text-[#9CB2A7]">
                Try clearing the search query or switching back to All systems.
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
                  setImpactedOnly(false);
                }}
              >
                Reset Map Filters
              </Button>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              fitViewOptions={{ padding: 0.24 }}
              minZoom={0.35}
              maxZoom={1.7}
              onNodeClick={(_event, node) => {
                setSelectedNodeId(node.id);
                setTechExpanded(false);
              }}
              onNodeMouseEnter={(_event, node) => setHoveredNodeId(node.id)}
              onNodeMouseLeave={() => setHoveredNodeId(null)}
              proOptions={{ hideAttribution: true }}
            >
              <ViewportController
                triggerKey={`${impactedOnly}-${typeFilter}-${nodes.length}-${sourceSystem ?? 'all'}`}
                focusNodeId={panTargetId}
                fitNonce={fitNonce}
              />
              <Background
                id="blueprint-minor"
                variant={BackgroundVariant.Lines}
                color="#173D2E"
                gap={32}
                lineWidth={1}
              />
              <Background
                id="blueprint-dots"
                variant={BackgroundVariant.Dots}
                color="#2E654F"
                gap={32}
                size={1.4}
              />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                style={{ width: 128, height: 82 }}
                className="hidden sm:block"
                maskColor="rgba(9, 27, 20, 0.72)"
                nodeColor={(n) => {
                  const d = n.data as SystemNodeData | undefined;
                  if (d?.isSource) return '#B83353';
                  if (d?.affected) return CANVAS_EDGE_RISK_HEX[d.affected.risk];
                  return '#D9B166';
                }}
              />
            </ReactFlow>
          )}
        </div>

        {selectedGraphNode && (
          <aside
            className="lg:col-span-4 rounded-xl surface-cream p-5 flex flex-col justify-between gap-4"
            aria-label="Selected system details"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#52665C]">
                    <span className="capitalize">{selectedGraphNode.type}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{selectedGraphNode.owner_team}</span>
                  </div>
                  <h3 className="text-base font-mono font-bold text-[#11241C] mt-1 truncate">
                    {selectedGraphNode.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  aria-label="Close system details panel"
                  className="p-1.5 rounded-lg text-[#52665C] hover:text-[#11241C] hover:bg-[#EFE9DA] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {sourceSystem === selectedGraphNode.id && (
                  <Badge tone="primary">Change Source</Badge>
                )}
                {selectedAffected ? (
                  <>
                    <RiskBadge risk={selectedAffected.risk} />
                    <FailureModeBadge mode={selectedAffected.failure_mode} />
                    <span className="text-xs font-mono text-[#52665C] tabular-nums">
                      Hop {selectedAffected.hop_distance}
                    </span>
                  </>
                ) : (
                  <RiskBadge risk={selectedGraphNode.criticality} />
                )}
              </div>

              <div className="border-t border-[#E5DEC9] pt-3">
                <p className="text-xs font-medium text-[#52665C] mb-1">
                  {selectedAffected ? 'Why this system is at risk' : 'System role in NovaCart'}
                </p>
                <p className="text-sm text-[#11241C] leading-relaxed">
                  {selectedAffected
                    ? selectedAffected.plain_english_why
                    : selectedGraphNode.description}
                </p>
              </div>

              {selectedAffected && (
                <div className="border-t border-[#E5DEC9] pt-3">
                  <p className="text-xs font-medium text-[#52665C] mb-1.5">Propagation path</p>
                  <p className="font-mono text-xs text-[#11241C] bg-[#F7F3EA] border border-[#DDD3BE] rounded-lg px-3 py-2 break-words">
                    {selectedAffected.propagation_path.join(' -> ')}
                  </p>
                </div>
              )}

              {/* Interactive Upstream / Downstream Neighbors */}
              {(selectedLineage.upstreamNeighbors.length > 0 ||
                selectedLineage.downstreamNeighbors.length > 0) && (
                <div className="border-t border-[#E5DEC9] pt-3 space-y-2.5">
                  {selectedLineage.upstreamNeighbors.length > 0 && (
                    <div>
                      <p className="text-[11px] font-medium text-[#52665C] mb-1.5">
                        Reads from ({selectedLineage.upstreamNeighbors.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedLineage.upstreamNeighbors.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => jumpToNode(n.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono bg-[#F7F3EA] border border-[#D6CCB6] text-[#11241C] hover:border-[#7A1C33] hover:text-[#7A1C33] transition-colors cursor-pointer"
                          >
                            <span>{n.id}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedLineage.downstreamNeighbors.length > 0 && (
                    <div>
                      <p className="text-[11px] font-medium text-[#52665C] mb-1.5">
                        Feeds into ({selectedLineage.downstreamNeighbors.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedLineage.downstreamNeighbors.map(({ node }) => (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => jumpToNode(node.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono bg-[#E8F1EC] border border-[#B6D1C2] text-[#0F291F] hover:border-[#7A1C33] hover:text-[#7A1C33] transition-colors cursor-pointer"
                          >
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            <span>{node.id}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {citedMemories.length > 0 && (
                <div className="border-t border-[#E5DEC9] pt-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#143D2E]">
                    <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Past incident that taught us this</span>
                  </div>
                  {citedMemories.map((mem) => (
                    <div
                      key={mem.incident.id}
                      className="rounded-lg border border-[#B6D1C2] bg-[#E8F1EC] p-3 text-xs space-y-1"
                    >
                      <p className="font-semibold text-[#0F291F]">
                        Incident #{mem.incident.incident_number}: {mem.incident.title}
                      </p>
                      <p className="text-[#1F4A39] leading-relaxed">
                        {mem.incident.lessons_learned}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-[#E5DEC9] pt-3">
                <button
                  type="button"
                  aria-expanded={techExpanded}
                  onClick={() => setTechExpanded((prev) => !prev)}
                  className="flex items-center justify-between w-full text-xs font-semibold text-[#7A1C33] hover:text-[#5C1224] py-1 cursor-pointer"
                >
                  <span>Technical details &amp; schema fields</span>
                  {techExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {techExpanded && (
                  <div className="mt-2 space-y-2 text-xs text-[#52665C] bg-[#F7F3EA] border border-[#DDD3BE] rounded-lg p-3">
                    {selectedAffected && (
                      <p className="font-mono text-[#11241C] leading-relaxed break-words">
                        {selectedAffected.technical_details}
                      </p>
                    )}
                    <p>
                      Tracked fields:{' '}
                      <span className="font-mono text-[#11241C]">
                        {selectedGraphNode.key_fields.join(', ')}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {onSimulateNode && (
              <div className="border-t border-[#E5DEC9] pt-3">
                <Button
                  size="sm"
                  variant="primary"
                  className="w-full"
                  onClick={() => onSimulateNode(selectedGraphNode.id)}
                >
                  <Play className="w-3.5 h-3.5" />
                  Simulate Change From {selectedGraphNode.id}
                </Button>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
