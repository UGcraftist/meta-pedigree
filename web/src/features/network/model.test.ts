import { describe, expect, it } from 'vitest';
import type { RelationEdgeRow, TreeNodeRow } from '../../lib/types';
import { buildNetwork, chainFor, edgeStyle, layoutNetwork, orgRelationTypes, orient } from './model';

const NETWORK_PREDICATES_UNDER_TEST = ['acquired', 'split_from', 'controlled_by', 'related_to'];

function node(id: string, name = id): TreeNodeRow {
  return {
    id,
    name,
    kind: 'company',
    country_code: 'US',
    founded_date: null,
    founded_precision: 'unknown',
    depth: 0,
    is_root: true,
    child_count: 0,
    parent_count: 0,
  };
}

function relation(
  over: Partial<RelationEdgeRow> & { subject_id: string; object_id: string; predicate_code: string },
): RelationEdgeRow {
  return {
    fact_id: `f-${over.subject_id}-${over.object_id}-${over.predicate_code}`,
    subject_kind: 'org',
    object_kind: 'org',
    label_zh: over.predicate_code,
    label_en: null,
    implied_parent: true,
    parent_end: 'subject',
    relation_date: null,
    start_precision: 'year',
    end_date: null,
    end_precision: null,
    qualifier: null,
    amount: null,
    ...over,
  };
}

const NODES = [node('a', 'A'), node('b', 'B'), node('c', 'C'), node('d', 'D')];

describe('orient', () => {
  it('normalises the three object→subject predicates and leaves the rest', () => {
    expect(
      orient(relation({ subject_id: 'c', object_id: 'b', predicate_code: 'split_from', parent_end: 'object' })),
    ).toEqual({
      from: 'b',
      to: 'c',
    });
    expect(
      orient(relation({ subject_id: 'b', object_id: 'c', predicate_code: 'controlled_by', parent_end: 'object' })),
    ).toEqual({
      from: 'c',
      to: 'b',
    });
    expect(
      orient(relation({ subject_id: 'b', object_id: 'c', predicate_code: 'merged_into', parent_end: 'object' })),
    ).toEqual({
      from: 'c',
      to: 'b',
    });
    expect(orient(relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }))).toEqual({
      from: 'a',
      to: 'b',
    });
    expect(
      orient(relation({ subject_id: 'a', object_id: 'd', predicate_code: 'allied_with', implied_parent: false })),
    ).toEqual({ from: 'a', to: 'd' });
  });
});

describe('buildNetwork', () => {
  it('aggregates per (pair, predicate) and keeps every fact id', () => {
    const model = buildNetwork(NODES, [
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired', fact_id: 'f1' }),
      relation({ subject_id: 'b', object_id: 'a', predicate_code: 'acquired', fact_id: 'f2' }),
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'related_to', implied_parent: false, fact_id: 'f3' }),
    ]);
    // same pair, two different predicates → two drawn edges
    expect(model.edges).toHaveLength(2);
    const acquired = model.edges.find((edge) => edge.predicate === 'acquired')!;
    expect(acquired.count).toBe(2);
    expect(acquired.factIds.sort()).toEqual(['f1', 'f2']);
    expect(model.edges.find((edge) => edge.predicate === 'related_to')!.count).toBe(1);
  });

  it('assigns a bundle offset when several predicates share the same pair', () => {
    const model = buildNetwork(NODES, [
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }),
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'related_to', implied_parent: false }),
    ]);
    expect(model.edges.map((edge) => edge.offset).sort()).toEqual([0, 1]);
  });

  it('captures the undirected hover neighbourhood and the predicates present', () => {
    const model = buildNetwork(NODES, [
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }),
      relation({ subject_id: 'c', object_id: 'd', predicate_code: 'allied_with', implied_parent: false }),
    ]);
    expect([...model.neighbours.get('a')!]).toEqual(['b']);
    expect([...model.neighbours.get('b')!]).toEqual(['a']);
    expect(model.predicates.map((p) => p.code)).toEqual(['acquired', 'allied_with']);
  });

  it('lists registry codes with no instance so the legend can mark them', () => {
    const model = buildNetwork(
      NODES,
      [relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' })],
      [
        { code: 'acquired', label_zh: '收购' },
        { code: 'renamed_from', label_zh: '更名自' },
      ],
    );
    expect(model.registryOnly).toEqual(['renamed_from']);
  });
});

describe('chainFor (FR-012)', () => {
  const lineage = buildNetwork(NODES, [
    // A acquired B (A→B), B split_from C (B→C): chain of B is A, B, C
    relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }),
    relation({ subject_id: 'c', object_id: 'b', predicate_code: 'split_from', parent_end: 'object' }),
  ]);

  it('walks ancestors and descendants in both directions', () => {
    expect([...chainFor(lineage, 'b')].sort()).toEqual(['a', 'b', 'c']);
    expect([...chainFor(lineage, 'a')].sort()).toEqual(['a', 'b', 'c']);
    expect([...chainFor(lineage, 'c')].sort()).toEqual(['a', 'b', 'c']);
  });

  it('never propagates a non-lineage edge into the chain', () => {
    const mixed = buildNetwork(NODES, [
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }),
      relation({ subject_id: 'b', object_id: 'd', predicate_code: 'allied_with', implied_parent: false }),
    ]);
    expect([...chainFor(mixed, 'a')].sort()).toEqual(['a', 'b']);
    expect([...chainFor(mixed, 'd')]).toEqual(['d']);
  });

  it('returns an empty chain for a person/unknown id (the network is org-only)', () => {
    const person = 'a6c200b4-3e09-538b-a19f-cd8ba5fd9d92';
    expect(chainFor(lineage, person).size).toBe(0);
  });

  it('terminates on a cycle and handles no focus', () => {
    const cycle = buildNetwork(NODES, [
      relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }),
      relation({ subject_id: 'b', object_id: 'a', predicate_code: 'acquired' }),
    ]);
    expect([...chainFor(cycle, 'a')].sort()).toEqual(['a', 'b']);
    expect(chainFor(cycle, null).size).toBe(0);
  });
});

describe('layoutNetwork', () => {
  const model = buildNetwork(NODES, [
    relation({ subject_id: 'a', object_id: 'b', predicate_code: 'acquired' }),
    relation({ subject_id: 'b', object_id: 'c', predicate_code: 'split_from', parent_end: 'object' }),
  ]);

  it('is a pure function of (data, seed): same seed → identical positions', () => {
    const first = layoutNetwork(model, 7);
    const second = layoutNetwork(model, 7);
    for (const [id, point] of first) expect(second.get(id)).toEqual(point);
  });

  it('fits every position inside the viewport bounds', () => {
    const positions = layoutNetwork(model, 7);
    for (const point of positions.values()) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(1100);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(760);
    }
  });

  it('fits a dense 100-org/700-edge graph inside the viewport (guards normalisation)', () => {
    const nodes = Array.from({ length: 100 }, (_, i) => node(`n-${i}`, `N${i}`));
    const relations = Array.from({ length: 700 }, (_, i) =>
      relation({
        subject_id: `n-${i % 100}`,
        object_id: `n-${(i * 37 + 11) % 100}`,
        predicate_code: NETWORK_PREDICATES_UNDER_TEST[i % NETWORK_PREDICATES_UNDER_TEST.length],
      }),
    );
    const dense = buildNetwork(nodes, relations);
    const positions = layoutNetwork(dense, 3);
    const xs = [...positions.values()].map((p) => p.x);
    const ys = [...positions.values()].map((p) => p.y);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(1100);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(760);
  });

  it('changes the picture for the next seed (重排)', () => {
    const a = layoutNetwork(model, 7);
    const b = layoutNetwork(model, 8);
    expect([...a.entries()].some(([id, point]) => b.get(id)?.x !== point.x || b.get(id)?.y !== point.y)).toBe(true);
  });
});

describe('orgRelationTypes (legend filter)', () => {
  const base = {
    code: 'acquired',
    label_zh: '收购',
    label_en: null,
    implied_parent: true,
    parent_end: 'subject' as const,
  };

  it('keeps org→org types and drops single-ended / non-active ones', () => {
    const types = [
      { ...base, subject_kinds: ['org'], object_kinds: ['org'], is_active: true },
      { ...base, code: 'founded', subject_kinds: ['org'], object_kinds: [], is_active: true },
      { ...base, code: 'worked_at', subject_kinds: ['person'], object_kinds: ['org'], is_active: true },
      { ...base, code: 'retired', subject_kinds: ['org'], object_kinds: ['org'], is_active: false },
    ];
    expect(orgRelationTypes(types).map((type) => type.code)).toEqual(['acquired']);
  });

  it('is permissive when the kind columns are missing (PostgREST select regression)', () => {
    // The legend must not silently empty when a fetch forgets the kind columns.
    const missing = [
      {
        ...base,
        subject_kinds: undefined as unknown as null,
        object_kinds: undefined as unknown as null,
        is_active: true,
      },
    ];
    expect(orgRelationTypes(missing).map((type) => type.code)).toEqual(['acquired']);
  });

  it('treats an empty subject_kinds as any subject kind', () => {
    const types = [{ ...base, subject_kinds: [] as string[], object_kinds: ['org'], is_active: true }];
    expect(orgRelationTypes(types)).toHaveLength(1);
  });
});

describe('edgeStyle', () => {
  it('maps known predicates and falls back for unknown registry codes', () => {
    expect(edgeStyle('acquired')).toBe('acquired');
    expect(edgeStyle('allied_with')).toBe('allied');
    expect(edgeStyle('some_new_type')).toBe('unknown');
  });
});
