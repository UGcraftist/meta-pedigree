/**
 * S-04 network model (T-012, CR-014). Pure: aggregation, orientation, lineage
 * chain and a seeded, synchronous layout — no React, no fetch.
 *
 * `relation_edges` (0010/0013) keeps the raw subject/object of every published
 * org→org relation plus `parent_end`; the client orients an implied_parent edge
 * from that registry column (falling back to the 0003 codes only while 0013 is
 * not applied), so the network and the pedigree agree.
 */
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, randomLcg } from 'd3';
import type { RelationEdgeRow, TreeNodeRow } from '../../lib/types';
import type { RelationTypeMetaRow } from '../../lib/api';

export interface NetworkNode {
  id: string;
  name: string;
  kind: string;
  country: string | null;
}

/** One drawn edge: aggregated per (pair, predicate), never per pair alone. */
export interface NetworkEdge {
  key: string;
  predicate: string;
  label: string;
  /** the two ends regardless of orientation — what the SVG draws */
  a: string;
  b: string;
  /** oriented parent → child for lineage predicates, else a → b */
  from: string;
  to: string;
  impliedParent: boolean;
  /** every fact behind this drawn edge (provenance chip, ux.md:91) */
  factIds: string[];
  count: number;
  dates: string[];
  /** bundle index within the same unordered pair (0 for the first edge) */
  offset: number;
}

export interface NetworkModel {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  /** undirected hover neighbourhood (both orientations) */
  neighbours: Map<string, Set<string>>;
  /** every predicate present in the data, with its registry label if known */
  predicates: { code: string; label: string }[];
  /** codes from the registry with no instance today — the legend must list them */
  registryOnly: string[];
}

/**
 * Orientation comes from the registry (`parent_end`, 0013). Before 0013 is
 * applied the column is absent, so fall back to the 0003 codes to keep the
 * network correct rather than silently reversing three polarities.
 */
export function orient(edge: RelationEdgeRow): { from: string; to: string } {
  if (!edge.implied_parent) return { from: edge.subject_id, to: edge.object_id };
  const parentEnd =
    edge.parent_end ??
    (['split_from', 'controlled_by', 'merged_into'].includes(edge.predicate_code) ? 'object' : 'subject');
  if (parentEnd === 'object') return { from: edge.object_id, to: edge.subject_id };
  return { from: edge.subject_id, to: edge.object_id };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * The legend may list only types this view can draw (org→org). Rows from
 * PostgREST can omit the kind columns (old select) — treat missing as permissive
 * so a fetch regression cannot silently empty the legend; an explicit empty
 * `object_kinds` still means "no object" (0006_write_rpc.sql:154-166).
 */
export function orgRelationTypes(types: RelationTypeMetaRow[]): RelationTypeMetaRow[] {
  return types.filter(
    (type) =>
      (type.subject_kinds == null || type.subject_kinds.length === 0 || type.subject_kinds.includes('org')) &&
      (type.object_kinds == null || type.object_kinds.includes('org')) &&
      type.is_active !== false,
  );
}

export function buildNetwork(
  nodes: TreeNodeRow[],
  relations: RelationEdgeRow[],
  registry: { code: string; label_zh: string | null }[] = [],
): NetworkModel {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const aggregated = new Map<string, NetworkEdge>();
  for (const relation of relations) {
    if (!byId.has(relation.subject_id) || !byId.has(relation.object_id)) continue;
    const oriented = orient(relation);
    const key = `${pairKey(relation.subject_id, relation.object_id)}|${relation.predicate_code}`;
    const existing = aggregated.get(key);
    if (existing) {
      existing.count += 1;
      existing.factIds.push(relation.fact_id);
      if (relation.relation_date) existing.dates.push(relation.relation_date);
      continue;
    }
    aggregated.set(key, {
      key,
      predicate: relation.predicate_code,
      label: relation.label_zh ?? relation.predicate_code,
      a: relation.subject_id,
      b: relation.object_id,
      from: oriented.from,
      to: oriented.to,
      impliedParent: relation.implied_parent,
      factIds: [relation.fact_id],
      count: 1,
      dates: relation.relation_date ? [relation.relation_date] : [],
      offset: 0,
    });
  }

  // Parallel same-pair edges would be painted on top of each other; give each
  // an index so the screen can offset it perpendicular to the line.
  const pairCounts = new Map<string, number>();
  for (const edge of aggregated.values()) {
    const pair = pairKey(edge.a, edge.b);
    const index = pairCounts.get(pair) ?? 0;
    edge.offset = index;
    pairCounts.set(pair, index + 1);
  }

  const neighbours = new Map<string, Set<string>>();
  for (const node of nodes) neighbours.set(node.id, new Set());
  for (const edge of aggregated.values()) {
    neighbours.get(edge.a)?.add(edge.b);
    neighbours.get(edge.b)?.add(edge.a);
  }

  const labels = new Map(registry.map((type) => [type.code, type.label_zh ?? type.code]));
  for (const edge of aggregated.values()) if (!labels.has(edge.predicate)) labels.set(edge.predicate, edge.label);
  const present = new Set([...aggregated.values()].map((edge) => edge.predicate));
  const predicates = [...present].sort().map((code) => ({ code, label: labels.get(code) ?? code }));
  const registryOnly = registry
    .map((type) => type.code)
    .filter((code) => !present.has(code))
    .sort();

  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      name: node.name,
      kind: node.kind,
      country: node.country_code,
    })),
    edges: [...aggregated.values()].sort((a, b) => a.key.localeCompare(b.key)),
    neighbours,
    predicates,
    registryOnly,
  };
}

/**
 * FR-012: the lineage chain of `focus` = ancestors ∪ descendants ∪ itself,
 * traversing **implied_parent** edges only. A related_to/allied_with edge is
 * drawn but never propagates, so it cannot pull a stranger into the chain.
 */
export function chainFor(model: NetworkModel, focus: string | null): Set<string> {
  if (!focus) return new Set();
  // The network is org-only: a person/unknown UUID must dim nothing at all.
  if (!model.nodes.some((node) => node.id === focus)) return new Set();
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<string>>();
  for (const edge of model.edges) {
    if (!edge.impliedParent) continue;
    if (!parents.has(edge.to)) parents.set(edge.to, new Set());
    if (!children.has(edge.from)) children.set(edge.from, new Set());
    parents.get(edge.to)!.add(edge.from);
    children.get(edge.from)!.add(edge.to);
  }
  const walk = (start: string, next: Map<string, Set<string>>): Set<string> => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
      const id = stack.pop()!;
      for (const other of next.get(id) ?? []) {
        if (!seen.has(other)) {
          seen.add(other);
          stack.push(other);
        }
      }
    }
    return seen;
  };
  const chain = walk(focus, parents);
  for (const id of walk(focus, children)) chain.add(id);
  chain.delete(focus);
  chain.add(focus);
  return chain;
}

export interface NetworkPosition {
  x: number;
  y: number;
}

const LAYOUT_WIDTH = 1100;
const LAYOUT_HEIGHT = 760;
const TICKS = 200;

/**
 * A pure, seeded layout: d3-force with a deterministic random source, run
 * synchronously for a fixed tick budget, then stopped. Same (data, seed) →
 * identical positions, so "paused layout" is the default state and S-09 can
 * copy the same picture (FR-027).
 */
export function layoutNetwork(
  model: NetworkModel,
  seed: number,
  width = LAYOUT_WIDTH,
  height = LAYOUT_HEIGHT,
): Map<string, NetworkPosition> {
  interface SimNode extends NetworkPosition {
    id: string;
  }
  const simNodes: SimNode[] = model.nodes.map((node) => ({ id: node.id, x: 0, y: 0 }));
  const simLinks = model.edges.map((edge) => ({ source: edge.from, target: edge.to }));
  const simulation = forceSimulation(simNodes)
    .randomSource(randomLcg(seed))
    .force(
      'link',
      forceLink<SimNode, { source: string; target: string }>(simLinks)
        .id((d) => (d as SimNode).id)
        .distance(70),
    )
    .force('charge', forceManyBody().strength(-160))
    .force('center', forceCenter(width / 2, height / 2))
    .force('collide', forceCollide(14))
    .stop();
  for (let i = 0; i < TICKS; i += 1) simulation.tick();
  simulation.stop();
  // Normalise the settled graph into the viewport: force layouts drift far
  // outside the viewBox on dense data, so fit the bounds with padding.
  const xs = simNodes.map((node) => node.x);
  const ys = simNodes.map((node) => node.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = Math.min((width - 120) / spanX, (height - 120) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  const positions = new Map<string, NetworkPosition>();
  for (const node of simNodes) {
    positions.set(node.id, {
      x: Math.round(offsetX + (node.x - minX) * scale),
      y: Math.round(offsetY + (node.y - minY) * scale),
    });
  }
  return positions;
}

/**
 * A small presentational map: known codes keep their line style, anything the
 * registry adds later gets the neutral `unknown` style (CR-016: a neutral class
 * for unknown codes, not a transport of semantics).
 */
export function edgeStyle(predicate: string): string {
  if (predicate === 'acquired') return 'acquired';
  if (predicate === 'merged_into') return 'merged';
  if (predicate === 'split_from') return 'split';
  if (predicate === 'renamed_from') return 'renamed';
  if (predicate === 'controlled_by') return 'controlled';
  if (predicate === 'allied_with') return 'allied';
  if (predicate === 'related_to') return 'related';
  return 'unknown';
}
