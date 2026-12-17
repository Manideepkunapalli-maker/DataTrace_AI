import fs from 'node:fs';
import path from 'node:path';
import type {
  ChangeType,
  DependencyGraphData,
  FailureMode,
  GraphEdge,
  GraphNode,
  RiskLevel,
} from '../../shared/types';

export interface DownstreamImpactCandidate {
  node: GraphNode;
  hopDistance: number;
  path: string[];
  matchedEdges: GraphEdge[];
  fieldMatched: boolean;
  baselineRisk: RiskLevel;
  baselineFailureMode: FailureMode;
}

const RISK_ORDER: Record<RiskLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function loadSeedGraph(): DependencyGraphData {
  const graphPath = path.resolve(process.cwd(), 'server', 'graph', 'seed_graph.json');
  const raw = fs.readFileSync(graphPath, 'utf-8');
  return JSON.parse(raw) as DependencyGraphData;
}

export class DependencyGraph {
  private data: DependencyGraphData;
  private nodeMap: Map<string, GraphNode>;
  private outgoingEdges: Map<string, GraphEdge[]>;
  private incomingEdges: Map<string, GraphEdge[]>;

  constructor(data?: DependencyGraphData) {
    this.data = data ?? loadSeedGraph();
    this.nodeMap = new Map(this.data.nodes.map((n) => [n.id, n]));
    this.outgoingEdges = new Map();
    this.incomingEdges = new Map();

    for (const node of this.data.nodes) {
      this.outgoingEdges.set(node.id, []);
      this.incomingEdges.set(node.id, []);
    }

    for (const edge of this.data.edges) {
      const out = this.outgoingEdges.get(edge.source) ?? [];
      out.push(edge);
      this.outgoingEdges.set(edge.source, out);

      const inc = this.incomingEdges.get(edge.target) ?? [];
      inc.push(edge);
      this.incomingEdges.set(edge.target, inc);
    }
  }

  getGraphData(): DependencyGraphData {
    return this.data;
  }

  getNode(nodeId: string): GraphNode | undefined {
    return this.nodeMap.get(nodeId);
  }

  getAllNodeIds(): string[] {
    return this.data.nodes.map((n) => n.id);
  }

  /**
   * Computes downstream impacted nodes from a source system using BFS.
   * Weights edges that explicitly reference the changed field/column higher,
   * while still propagating through critical multi-hop paths (up to maxHops).
   */
  findDownstreamImpacts(
    sourceSystemId: string,
    fieldOrColumn: string,
    changeType: ChangeType,
    maxHops = 4
  ): DownstreamImpactCandidate[] {
    const normalizedField = fieldOrColumn.toLowerCase().trim();
    const startNode = this.nodeMap.get(sourceSystemId);
    if (!startNode) {
      return [];
    }

    const visited = new Map<string, DownstreamImpactCandidate>();
    const queue: Array<{ nodeId: string; hop: number; path: string[]; edges: GraphEdge[]; fieldMatch: boolean }> = [
      { nodeId: sourceSystemId, hop: 0, path: [sourceSystemId], edges: [], fieldMatch: true },
    ];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.hop >= maxHops) continue;

      const edges = this.outgoingEdges.get(current.nodeId) ?? [];
      for (const edge of edges) {
        const targetNode = this.nodeMap.get(edge.target);
        if (!targetNode) continue;

        const edgeMatchesField =
          normalizedField === 'unknown' ||
          normalizedField === '' ||
          edge.fields_used.some((f) => f.toLowerCase() === normalizedField) ||
          targetNode.key_fields.some((f) => f.toLowerCase() === normalizedField);

        // If we are beyond hop 1 and neither edge nor target touches the field, only propagate if pipeline/api hub
        const isTransitHub = targetNode.type === 'api' || targetNode.type === 'pipeline' || targetNode.type === 'database';
        if (current.hop >= 1 && !edgeMatchesField && !isTransitHub) {
          continue;
        }

        const nextHop = current.hop + 1;
        const nextPath = [...current.path, targetNode.id];
        const nextEdges = [...current.edges, edge];
        const combinedFieldMatch = current.fieldMatch && edgeMatchesField;

        const baselineRisk = this.computeBaselineRisk(targetNode, nextHop, combinedFieldMatch, changeType);
        const baselineFailureMode = this.inferFailureMode(targetNode, edge, changeType);

        const existing = visited.get(targetNode.id);
        if (
          !existing ||
          (combinedFieldMatch && !existing.fieldMatched) ||
          nextHop < existing.hopDistance
        ) {
          visited.set(targetNode.id, {
            node: targetNode,
            hopDistance: nextHop,
            path: nextPath,
            matchedEdges: nextEdges,
            fieldMatched: combinedFieldMatch,
            baselineRisk,
            baselineFailureMode,
          });
        }

        if (nextPath.length <= maxHops + 1 && !current.path.includes(targetNode.id)) {
          queue.push({
            nodeId: targetNode.id,
            hop: nextHop,
            path: nextPath,
            edges: nextEdges,
            fieldMatch: combinedFieldMatch,
          });
        }
      }
    }

    return Array.from(visited.values()).sort((a, b) => {
      const riskDiff = RISK_ORDER[b.baselineRisk] - RISK_ORDER[a.baselineRisk];
      if (riskDiff !== 0) return riskDiff;
      if (a.hopDistance !== b.hopDistance) return a.hopDistance - b.hopDistance;
      return a.node.id.localeCompare(b.node.id);
    });
  }

  private computeBaselineRisk(
    node: GraphNode,
    hopDistance: number,
    fieldMatched: boolean,
    changeType: ChangeType
  ): RiskLevel {
    let score = 0;
    if (node.criticality === 'critical') score += 3;
    else if (node.criticality === 'high') score += 2;
    else score += 1;

    if (hopDistance === 1) score += 2;
    else if (hopDistance === 2) score += 1;

    if (fieldMatched) score += 2;

    if (
      changeType === 'column_type_change' ||
      changeType === 'api_field_change' ||
      changeType === 'column_rename_or_drop' ||
      changeType === 'pipeline_schedule_or_format_change'
    ) {
      score += 1;
    }

    if (score >= 7) return 'critical';
    if (score >= 5) return 'high';
    if (score >= 3) return 'medium';
    return 'low';
  }

  private inferFailureMode(
    node: GraphNode,
    edge: GraphEdge,
    changeType: ChangeType
  ): FailureMode {
    if (node.id === 'reporting-dashboard' || node.id === 'analytics_warehouse') {
      return changeType === 'column_rename_or_drop' ? 'silent_drop' : 'silent_wrong_result';
    }
    if (node.type === 'pipeline') {
      return changeType === 'pipeline_schedule_or_format_change' ? 'crash' : 'silent_drop';
    }
    if (node.id === 'billing-service' || node.id === 'order-service') {
      return 'crash';
    }
    if (node.id === 'fraud-detector' && changeType === 'enum_change') {
      return 'silent_drop';
    }
    if (edge.relation === 'consumes' && changeType === 'column_rename_or_drop') {
      return 'silent_drop';
    }
    if (changeType === 'nullability_change') {
      return 'crash';
    }
    return 'silent_wrong_result';
  }
}
