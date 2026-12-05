import { describe, expect, it, vi } from 'vitest';
import {
  buildOrgPayload,
  buildPersonPayload,
  buildRelationPayload,
  buildRelationTypePayload,
  buildSourcePayload,
  mapEntryError,
} from './model';

const org = {
  name: 'Acme Robotics',
  kind: 'company',
  country: 'us',
  foundedYear: '2019',
  sourceUrl: 'https://example.com/acme',
  sourceTitle: 'Acme history',
  noSource: false,
  visibility: 'public' as const,
};

describe('org payload', () => {
  it('builds the founded date, precision and source', () => {
    const built = buildOrgPayload(org);
    expect(built.ok).toBe(true);
    expect(built.payload).toMatchObject({
      name: 'Acme Robotics',
      country_code: 'US',
      founded_date: '2019-01-01',
      founded_precision: 'year',
      sources: [{ url: 'https://example.com/acme', title: 'Acme history' }],
    });
  });

  it('requires a source for a founded year unless no-source is checked', () => {
    expect(buildOrgPayload({ ...org, sourceUrl: '' }).errors.join(' ')).toContain('需要来源');
    expect(buildOrgPayload({ ...org, sourceUrl: '', noSource: true }).ok).toBe(true);
  });

  it('rejects a bad year, country and URL', () => {
    const built = buildOrgPayload({ ...org, foundedYear: '19', country: 'USA', sourceUrl: 'ftp://x' });
    expect(built.ok).toBe(false);
    expect(built.errors.join(' ')).toContain('四位数字');
    expect(built.errors.join(' ')).toContain('两个字母');
    expect(built.errors.join(' ')).toContain('http');
  });
});

describe('prefilled edit payload', () => {
  it('omits keys the editor did not touch when an id is present', () => {
    const built = buildOrgPayload({ ...org, id: '11111111-1111-4111-8111-111111111111' }, ['name']);
    expect(built.ok).toBe(true);
    expect(built.payload).toEqual({ id: '11111111-1111-4111-8111-111111111111', name: 'Acme Robotics' });
    // an edit without a touched list defaults to a name-only save
    const implicit = buildOrgPayload({ ...org, id: '11111111-1111-4111-8111-111111111111' });
    expect(implicit.payload).toEqual({ id: '11111111-1111-4111-8111-111111111111', name: 'Acme Robotics' });
    // the create path still carries every key
    const full = buildOrgPayload(org);
    expect(full.payload).toHaveProperty('founded_date');
  });

  it('a name-only save of a seeded org with a year and no source is valid', () => {
    // the real prefill: founded year comes from the row, sourceUrl is empty
    const built = buildOrgPayload(
      { ...org, id: '11111111-1111-4111-8111-111111111111', foundedYear: '1861', sourceUrl: '' },
      ['name'],
    );
    expect(built.ok).toBe(true);
    expect(built.errors).toEqual([]);
    expect(built.payload).toEqual({ id: '11111111-1111-4111-8111-111111111111', name: 'Acme Robotics' });
  });

  it('a source added on its own carries the unchanged founded_date so it can attach', () => {
    const built = buildOrgPayload(
      { ...org, id: '11111111-1111-4111-8111-111111111111', foundedYear: '1861', sourceUrl: 'https://example.com/mit' },
      ['name', 'sources'],
    );
    expect(built.ok).toBe(true);
    expect(built.payload).toMatchObject({
      founded_date: '1861-01-01',
      sources: [{ url: 'https://example.com/mit' }],
    });
  });

  it('refuses a source on a no-source edit and a source without a founded year', () => {
    const conflict = buildOrgPayload(
      { ...org, id: '11111111-1111-4111-8111-111111111111', foundedYear: '1861', noSource: true },
      ['name', 'sources'],
    );
    expect(conflict.ok).toBe(false);
    expect(conflict.errors.join(' ')).toContain('无来源');
    const noYear = buildOrgPayload(
      { ...org, id: '11111111-1111-4111-8111-111111111111', foundedYear: '', sourceUrl: 'https://example.com/x' },
      ['name', 'sources'],
    );
    expect(noYear.ok).toBe(false);
    expect(noYear.errors.join(' ')).toContain('成立年');
  });
});

describe('person / registry / source payloads', () => {
  it('omits untouched keys on a prefilled person edit', () => {
    const built = buildPersonPayload({
      name: 'Ada',
      country: 'GB',
      birthYear: '1815',
      deathYear: '',
      visibility: 'hidden',
      id: '11111111-1111-4111-8111-111111111111',
    });
    expect(built.payload).toEqual({ id: '11111111-1111-4111-8111-111111111111', name: 'Ada' });
  });

  it('builds person years with year precision and unknown when empty', () => {
    const built = buildPersonPayload({
      name: 'Ada',
      country: 'gb',
      birthYear: '1815',
      deathYear: '',
      visibility: 'public',
    });
    expect(built.payload).toMatchObject({
      country_code: 'GB',
      birth_date: '1815-01-01',
      birth_precision: 'year',
      death_precision: 'unknown',
    });
  });

  it('requires a lowercase code and a Chinese label', () => {
    expect(
      buildRelationTypePayload({
        code: 'Bad Code',
        labelZh: '',
        labelEn: '',
        impliedParent: true,
        parentEnd: 'subject',
        subjectKinds: '',
        objectKinds: '',
      }).ok,
    ).toBe(false);
    const ok = buildRelationTypePayload({
      code: 'electoral_alliance',
      labelZh: '选举联盟',
      labelEn: 'Electoral alliance',
      impliedParent: false,
      parentEnd: 'subject',
      subjectKinds: 'org, person',
      objectKinds: 'org',
    });
    expect(ok.payload).toMatchObject({
      code: 'electoral_alliance',
      subject_kinds: ['org', 'person'],
      object_kinds: ['org'],
    });
  });

  it('validates source URLs', () => {
    expect(buildSourcePayload({ url: 'nope', kind: 'article', title: '', author: '', page: '', quote: '', licence: '' }).ok).toBe(
      false,
    );
    expect(
      buildSourcePayload({ url: 'https://x.test/a', kind: 'article', title: '', author: '', page: '', quote: '', licence: '' }).ok,
    ).toBe(true);
  });
});

describe('relation payload', () => {
  const base = {
    subjectKind: 'org' as const,
    subjectId: '11111111-1111-4111-8111-111111111111',
    predicate: 'acquired',
    objectKind: 'org' as const,
    objectId: '22222222-2222-4222-8222-222222222222',
    startYear: '2021',
    endYear: '',
    sourceUrl: 'https://example.com/deal',
    sourceTitle: 'Deal',
    noSource: false,
    visibility: 'public' as const,
  };

  it('builds a fact payload with years, source and the three-end kinds', () => {
    const built = buildRelationPayload(base);
    expect(built.ok).toBe(true);
    expect(built.payload).toMatchObject({
      subject_kind: 'org',
      subject_id: base.subjectId,
      predicate_code: 'acquired',
      object_kind: 'org',
      object_id: base.objectId,
      start_date: '2021-01-01',
      start_precision: 'year',
      end_precision: 'unknown',
      sources: [{ url: 'https://example.com/deal', title: 'Deal' }],
    });
  });

  it('rejects a bad UUID, a missing predicate, an empty object and a missing source', () => {
    const built = buildRelationPayload({
      ...base,
      subjectId: 'not-a-uuid',
      predicate: '',
      objectKind: '',
      objectId: '',
      sourceUrl: '',
    });
    const joined = built.errors.join(' ');
    expect(joined).toContain('UUID');
    expect(joined).toContain('谓词');
    expect(joined).toContain('来源');
  });

  it('accepts a single-ended fact with no object', () => {
    const built = buildRelationPayload({ ...base, objectKind: '', objectId: '' });
    expect(built.ok).toBe(true);
    expect(built.payload).toMatchObject({ object_kind: null, object_id: null });
  });
});

describe('mapEntryError', () => {
  it('maps RPC exceptions to actionable Chinese messages', () => {
    expect(mapEntryError('editor role required')).toContain('编辑权限');
    expect(mapEntryError('dangling subject org 123')).toContain('悬空');
    expect(mapEntryError('fact needs a source or no_source=true')).toContain('来源');
    expect(mapEntryError('only published ↔ disputed is allowed (got x)')).toContain('争议');
    expect(mapEntryError('duplicate key value violates unique constraint')).toContain('编码已存在');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(mapEntryError('Failed to fetch')).toContain('操作未完成');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    expect(mapEntryError('predicate worked_at does not accept org subjects')).toContain('主体/客体');
    expect(mapEntryError('predicate founded requires an object')).toContain('客体');
    expect(mapEntryError('cannot extract elements from a scalar')).toContain('数组');
  });
});
