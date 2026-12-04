import { describe, expect, it } from 'vitest';
import { isRolePredicate, type RelationTypeRow } from './api';

const ROLE: RelationTypeRow = {
  code: 'worked_at',
  subject_kinds: ['person'],
  object_kinds: ['org'],
  attrs_schema: { properties: { role: {} } },
};

describe('isRolePredicate', () => {
  it('accepts a person → org predicate whose attrs schema has a role key', () => {
    expect(isRolePredicate(ROLE)).toBe(true);
  });

  it('treats empty subject_kinds as any subject kind', () => {
    // data-model.md:35: an empty subject_kinds array constrains nothing.
    expect(isRolePredicate({ ...ROLE, subject_kinds: [] })).toBe(true);
  });

  it('does not treat empty object_kinds as any object — it means no object', () => {
    // data-model.md:36 and 0006_write_rpc.sql:154-166: empty = single-ended
    // relation (e.g. `founded`), never "any object".
    expect(isRolePredicate({ ...ROLE, object_kinds: [] })).toBe(false);
  });

  it('rejects a predicate without attrs.role or with the wrong orientation', () => {
    expect(isRolePredicate({ ...ROLE, attrs_schema: { properties: {} } })).toBe(false);
    expect(isRolePredicate({ ...ROLE, subject_kinds: ['org'] })).toBe(false);
    expect(isRolePredicate({ ...ROLE, object_kinds: ['person'] })).toBe(false);
  });
});
