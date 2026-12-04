import { describe, expect, it } from 'vitest';
import {
  buildOrgPayload,
  buildPersonPayload,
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

describe('person / registry / source payloads', () => {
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
    expect(buildSourcePayload({ url: 'nope', kind: 'article', title: '', author: '', page: '', quote: '' }).ok).toBe(
      false,
    );
    expect(
      buildSourcePayload({ url: 'https://x.test/a', kind: 'article', title: '', author: '', page: '', quote: '' }).ok,
    ).toBe(true);
  });
});

describe('mapEntryError', () => {
  it('maps RPC exceptions to actionable Chinese messages', () => {
    expect(mapEntryError('editor role required')).toContain('编辑权限');
    expect(mapEntryError('dangling subject org 123')).toContain('悬空');
    expect(mapEntryError('fact needs a source or no_source=true')).toContain('来源');
    expect(mapEntryError('only published ↔ disputed is allowed (got x)')).toContain('争议');
    expect(mapEntryError('duplicate key value violates unique constraint')).toContain('编码已存在');
  });
});
