import type {
  AffectedSystem,
  DependencyGraphData,
  GraphEdge,
  GraphNode,
} from '../../shared/types';

export interface LineageFocus {
  activeNodeIds: Set<string>;
  activeEdgeIds: Set<string>;
  upstreamNeighbors: GraphNode[];
  downstreamNeighbors: Array<{ node: GraphNode; edge: GraphEdge }>;
}

/**
 * Computes full upstream + downstream connected lineage for a focused/hovered node
 * so users can spotlight an entire dependency chain on the topology canvas.
 */
export function computeNodeLineage(
  graphData: DependencyGraphData,
  focusNodeId: string | null
): LineageFocus {
  if (!focusNodeId) {
    return {
      activeNodeIds: new Set(),
      activeEdgeIds: new Set(),
      upstreamNeighbors: [],
      downstreamNeighbors: [],
    };
  }

  const nodeMap = new Map(graphData.nodes.map((n) => [n.id, n]));
  const activeNodeIds = new Set<string>([focusNodeId]);
  const activeEdgeIds = new Set<string>();

  // Walk downstream recursively
  const downQueue = [focusNodeId];
  const visitedDown = new Set<string>([focusNodeId]);
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    for (const edge of graphData.edges) {
      if (edge.source === curr) {
        activeEdgeIds.add(edge.id);
        activeNodeIds.add(edge.target);
        if (!visitedDown.has(edge.target)) {
          visitedDown.add(edge.target);
          downQueue.push(edge.target);
        }
      }
    }
  }

  // Walk upstream recursively
  const upQueue = [focusNodeId];
  const visitedUp = new Set<string>([focusNodeId]);
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    for (const edge of graphData.edges) {
      if (edge.target === curr) {
        activeEdgeIds.add(edge.id);
        activeNodeIds.add(edge.source);
        if (!visitedUp.has(edge.source)) {
          visitedUp.add(edge.source);
          upQueue.push(edge.source);
        }
      }
    }
  }

  const upstreamNeighbors = graphData.edges
    .filter((e) => e.target === focusNodeId)
    .map((e) => nodeMap.get(e.source))
    .filter((n): n is GraphNode => Boolean(n));

  const downstreamNeighbors = graphData.edges
    .filter((e) => e.source === focusNodeId)
    .map((e) => {
      const node = nodeMap.get(e.target);
      return node ? { node, edge: e } : null;
    })
    .filter((item): item is { node: GraphNode; edge: GraphEdge } => Boolean(item));

  return {
    activeNodeIds,
    activeEdgeIds,
    upstreamNeighbors,
    downstreamNeighbors,
  };
}

/**
 * Computes spacious architectural coordinates so custom cards never overlap labels or edges.
 */
export function computeArchitecturalPosition(
  node: GraphNode,
  index: number
): { x: number; y: number } {
  const base = node.position ?? {
    x: (index % 4) * 280,
    y: Math.floor(index / 4) * 140,
  };
  return {
    x: Math.round(base.x * 1.12),
    y: Math.round(base.y * 1.16),
  };
}

/**
 * Filters nodes by type tab and search query (matches system id, owner team, or tracked fields).
 */
export function filterMapNodes(
  nodes: GraphNode[],
  options: {
    typeFilter: 'all' | GraphNode['type'];
    searchQuery: string;
    impactedOnly: boolean;
    impactedNodeIds: Set<string>;
  }
): GraphNode[] {
  const q = options.searchQuery.trim().toLowerCase();
  return nodes.filter((n) => {
    if (options.impactedOnly && options.impactedNodeIds.size > 0 && !options.impactedNodeIds.has(n.id)) {
      return false;
    }
    if (options.typeFilter !== 'all' && n.type !== options.typeFilter) {
      return false;
    }
    if (!q) return true;
    return (
      n.id.toLowerCase().includes(q) ||
      n.label.toLowerCase().includes(q) ||
      n.owner_team.toLowerCase().includes(q) ||
      n.key_fields.some((f) => f.toLowerCase().includes(q))
    );
  });
}

/**
 * Summarizes blast radius severity distribution for map telemetry header.
 */
export function summarizeBlastRadius(affectedSystems: AffectedSystem[]): {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
} {
  let critical = 0;
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const sys of affectedSystems) {
    if (sys.risk === 'critical') critical++;
    else if (sys.risk === 'high') high++;
    else if (sys.risk === 'medium') medium++;
    else low++;
  }
  return {
    total: affectedSystems.length,
    critical,
    high,
    medium,
    low,
  };
}
