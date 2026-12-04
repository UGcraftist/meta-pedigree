/**
 * Dev-only fixture for the T-011 100-org browser check (CR-013). Never used in
 * a production build: `App.tsx` reads the `mp-fixture` localStorage flag only
 * when `import.meta.env.DEV` is true. Deterministic so two runs compare.
 */
import type { TreeData } from './api';
import type { RelationEdgeRow, TreeEdgeRow, TreeNodeRow } from './types';
import type { RelationTypeMetaRow } from './api';

export const SYNTHETIC_FIXTURE = 'synthetic-100';

const KINDS = ['company', 'lab', 'program'] as const;
const COUNTRIES = ['US', 'CN', 'DE', 'JP'] as const;
const PRECISIONS = ['year', 'month', 'day'] as const;

function synId(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

export function syntheticTree(orgCount = 100): TreeData {
  const nodes: TreeNodeRow[] = [];
  const edges: TreeEdgeRow[] = [];
  for (let i = 0; i < orgCount; i += 1) {
    const year = 1950 + ((i * 7) % 70);
    const precision = PRECISIONS[i % PRECISIONS.length];
    const founded =
      precision === 'year'
        ? `${year}-01-01`
        : precision === 'month'
          ? `${year}-0${(i % 9) + 1}-01`
          : `${year}-0${(i % 9) + 1}-${String((i % 27) + 1).padStart(2, '0')}`;
    // UUID-shaped ids: the URL-state focus gate only accepts UUIDs (T-024).
    const id = synId(i);
    nodes.push({
      id,
      name: `合成组织 ${String(i + 1).padStart(3, '0')}`,
      kind: KINDS[i % KINDS.length],
      country_code: COUNTRIES[i % COUNTRIES.length],
      founded_date: founded,
      founded_precision: precision,
      depth: null,
      is_root: true,
      child_count: 0,
      parent_count: 0,
    });
  }
  // Ten components of four orgs (indices 0–39); the remaining orgs are isolated.
  // One edge is a range so the S-03 "ranges" state has a fixture on screen.
  for (let group = 0; group < 10; group += 1) {
    const base = group * 4;
    for (let step = 0; step < 3; step += 1) {
      const child = base + step;
      const parent = base + step + 1;
      const relationYear = 1965 + ((child * 11) % 50);
      edges.push({
        fact_id: `syn-f-${child}`,
        parent_org_id: synId(parent),
        child_org_id: synId(child),
        predicate_code: 'split_from',
        relation_date: `${relationYear}-01-01`,
        start_precision: 'year',
        end_date: group === 0 && step === 0 ? `${relationYear + 9}-01-01` : null,
        end_precision: group === 0 && step === 0 ? 'year' : 'unknown',
        qualifier: 'exact',
        amount: null,
      });
    }
  }
  return { nodes, edges };
}

const NETWORK_PREDICATES: { code: string; label: string; implied: boolean; parentEnd: 'subject' | 'object' }[] = [
  { code: 'acquired', label: '收购', implied: true, parentEnd: 'subject' },
  { code: 'merged_into', label: '并入', implied: true, parentEnd: 'object' },
  { code: 'split_from', label: '拆分自', implied: true, parentEnd: 'object' },
  { code: 'controlled_by', label: '受控于', implied: true, parentEnd: 'object' },
  { code: 'renamed_from', label: '更名自', implied: false, parentEnd: 'subject' },
  { code: 'allied_with', label: '结盟', implied: false, parentEnd: 'subject' },
  { code: 'related_to', label: '相关', implied: false, parentEnd: 'subject' },
];

export function syntheticRelationTypes(): RelationTypeMetaRow[] {
  return NETWORK_PREDICATES.map((predicate) => ({
    code: predicate.code,
    label_zh: predicate.label,
    label_en: null,
    implied_parent: predicate.implied,
    parent_end: predicate.parentEnd,
    subject_kinds: ['org'],
    object_kinds: ['org'],
    is_active: true,
  }));
}

/** 1,500 deterministic org→org relations for the S-04 scale check (CR-014). */
export function syntheticRelations(nodes: TreeNodeRow[], count = 1500): RelationEdgeRow[] {
  const relations: RelationEdgeRow[] = [];
  for (let i = 0; i < count; i += 1) {
    const subject = nodes[i % nodes.length];
    let object = nodes[(i * 37 + 11) % nodes.length];
    if (object.id === subject.id) object = nodes[(i + 1) % nodes.length];
    const predicate = NETWORK_PREDICATES[i % NETWORK_PREDICATES.length];
    relations.push({
      fact_id: `syn-rel-${i}`,
      subject_kind: 'org',
      subject_id: subject.id,
      object_kind: 'org',
      object_id: object.id,
      predicate_code: predicate.code,
      label_zh: predicate.label,
      label_en: null,
      implied_parent: predicate.implied,
      parent_end: predicate.parentEnd,
      relation_date: `${1950 + (i % 70)}-01-01`,
      start_precision: 'year',
      end_date: null,
      end_precision: null,
      qualifier: 'exact',
      amount: null,
    });
  }
  return relations;
}
