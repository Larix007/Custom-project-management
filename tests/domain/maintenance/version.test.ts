// App_Version, App_Updates.NoticeFor and Dat_Migrations.ParseSchemaNumber (Tst_Compat oracles).
import { describe, expect, it } from 'vitest';
import {
  checksForUpdates, compareSemver, fileValue, fullVersion, MAX_ANNOUNCEMENT_BYTES, noticeFor, parseSchemaNumber, UNSTAMPED_BUILD, versionTitle, writerNotice,
} from '../../../src/domain/maintenance/version';

const OWN = { title: 'Tracker', version: '2.4.2', build: 'b100', schema: 23 };
const TRACKER_TEXTS = {
  available: '{title} {version} ({build}) is available: save your work and restart Excel.',
  readOnlyUntil: 'Until you restart, a tracker already updated by this version opens read-only.',
};

describe('version of the application and notice of a newer one (App_Version, App_Updates)', () => {
  it('F-APP-24 C-APP-01 C-APP-02 C-APP-03 the version reads "2.4.2 (build)", "-dev" for a development profile', () => {
    expect(fullVersion({ version: '2.4.2', build: 'source' })).toBe('2.4.2 (source)');
    expect(fullVersion({ version: '2.4.2', build: 'b7', profile: 'dev' })).toBe('2.4.2-dev (b7)');
    expect(versionTitle({ title: 'Tracker', version: '2.4.2', build: 'source' })).toBe('Tracker 2.4.2 (source)');
    expect(UNSTAMPED_BUILD).toBe('source');
  });

  it('R-APP-62 compareSemver compares x.y.z number by number, a suffix and a missing part aside', () => {
    expect(compareSemver('2.4.2', '2.4.2')).toBe(0);
    expect(compareSemver('2.4.10', '2.4.9')).toBe(1);
    expect(compareSemver('2.3.9', '2.4.0')).toBe(-1);
    expect(compareSemver('3', '2.9.9')).toBe(1);
    expect(compareSemver('2.4.2-dev', '2.4.2')).toBe(0);
    expect(compareSemver('2.x.1', '2.0.1')).toBe(0);
  });

  it('C-APP-27 fileValue reads "key=value" lines, the key case aside, both trimmed', () => {
    const content = 'Version = 2.5.0\r\nBUILD=b200\nmin_addin_schema= 24 \nnote';
    expect(fileValue(content, 'version')).toBe('2.5.0');
    expect(fileValue(content, 'build')).toBe('b200');
    expect(fileValue(content, 'MIN_ADDIN_SCHEMA')).toBe('24');
    expect(fileValue(content, 'missing')).toBe('');
  });

  it('F-APP-23 R-APP-62 noticeFor says nothing without a version or a build, for the same build, for an older version', () => {
    expect(noticeFor('build=b200', OWN, TRACKER_TEXTS)).toBe('');
    expect(noticeFor('version=2.5.0', OWN, TRACKER_TEXTS)).toBe('');
    expect(noticeFor('version=2.5.0\nbuild=B100', OWN, TRACKER_TEXTS)).toBe('');
    expect(noticeFor('version=2.4.1\nbuild=b099', OWN, TRACKER_TEXTS)).toBe('');
  });

  it('F-APP-23 R-APP-62 noticeFor announces another build of the same or of a newer version, with the read-only paragraph when its schema is higher', () => {
    expect(noticeFor('version=2.4.2\nbuild=b101', OWN, TRACKER_TEXTS)).toBe('Tracker 2.4.2 (b101) is available: save your work and restart Excel.');
    expect(noticeFor('version=2.5.0\nbuild=b200\nmin_addin_schema=23', OWN, TRACKER_TEXTS)).toBe('Tracker 2.5.0 (b200) is available: save your work and restart Excel.');
    expect(noticeFor('version=2.5.0\nbuild=b200\nmin_addin_schema=24', OWN, TRACKER_TEXTS)).toBe(
      'Tracker 2.5.0 (b200) is available: save your work and restart Excel.\n\nUntil you restart, a tracker already updated by this version opens read-only.',
    );
    expect(noticeFor('version=2.5.0\nbuild=b200\nmin_addin_schema=abc', OWN, TRACKER_TEXTS)).not.toContain('read-only');
  });

  it('C-APP-29 C-APP-03 C-APP-28 an announcement is read up to 4096 characters; an unstamped build checks nothing', () => {
    expect(MAX_ANNOUNCEMENT_BYTES).toBe(4096);
    expect(noticeFor(`${' '.repeat(4096)}\nversion=9.0.0\nbuild=z`, OWN, TRACKER_TEXTS)).toBe('');
    expect(checksForUpdates('source')).toBe(false);
    expect(checksForUpdates('')).toBe(false);
    expect(checksForUpdates('b100')).toBe(true);
  });

  it('R-GAP-01 parseSchemaNumber: 0 for anything that is not a short positive integer (Tst_Compat)', () => {
    expect(parseSchemaNumber('2')).toBe(2);
    expect(parseSchemaNumber(' 12 ')).toBe(12);
    expect(parseSchemaNumber('')).toBe(0);
    expect(parseSchemaNumber('2.1')).toBe(0);
    expect(parseSchemaNumber('-1')).toBe(0);
    expect(parseSchemaNumber('1234567890')).toBe(0);
  });

  it('F-APP-23 R-APP-62 a single file: the workspace written by a newer application announces it once it is opened by an older one', () => {
    expect(writerNotice({ version: '2.5.0', build: 'b200' }, OWN, TRACKER_TEXTS)).toBe('Tracker 2.5.0 (b200) is available: save your work and restart Excel.');
    expect(writerNotice({ version: '2.4.2', build: 'b200' }, OWN, TRACKER_TEXTS)).toBe('');
    expect(writerNotice({ version: '2.4.0', build: 'b001' }, OWN, TRACKER_TEXTS)).toBe('');
    expect(writerNotice(undefined, OWN)).toBe('');
  });
});
