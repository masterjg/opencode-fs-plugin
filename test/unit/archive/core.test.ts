import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import { ArchiveEntryKindResolver } from '@/core/archive/mode/archive-entry-kind-resolver.js';
import { InputByteReader as ArchiveInputByteReader } from '@/core/archive/members/input-byte-reader.js';
import { ArchiveMemberNameNormalizer } from '@/core/archive/safe/archive-member-name-normalizer.js';
import { ArchiveMemberPathResolver } from '@/core/archive/safe/archive-member-path-resolver.js';
import type { Plan as ArchivePlan } from '@/core/archive/extraction/plan.js';
import { chunkStream } from '@support/chunk-stream.js';
import { DeepestDirectoryPlanSelector } from '@/core/archive/extraction/deepest-directory-plan-selector.js';
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import { NameFilterSelector } from '@/core/archive/members/name-filter-selector.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { PlanPermissionChecker } from '@/core/archive/checks/plan-permission-checker.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import { RelativeArchiveSourceNamer } from '@/core/archive/members/relative-archive-source-namer.js';
import { RelativeLinkTargetChecker } from '@/core/archive/checks/relative-link-target-checker.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import { SymlinkCollisionChecker } from '@/core/archive/checks/symlink-collision-checker.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';

const NUMERIC_ARCHIVE_INPUT = 1;
const DIRECTORY_FILE_TYPE = 0o040000;
const SYMLINK_FILE_TYPE = 0o120000;
const REGULAR_FILE_TYPE = 0o100000;
const STRIP_ONE_SEGMENT = 1;
const STRIP_TWO_SEGMENTS = 2;

const target = (full: string): ResolvedTarget => ({
  full,
  outside: false,
  realAncestor: path.dirname(full),
  requested: path.basename(full),
});

const plan = (full: string, kind: ArchiveEntryKind): ArchivePlan => ({ kind, target: target(full) });

it('resolves archive kinds and filters names', (): void => {
  const kinds = new ArchiveEntryKindResolver();
  expect(kinds.resolve(DIRECTORY_FILE_TYPE)).toBe('directory');
  expect(kinds.resolve(SYMLINK_FILE_TYPE)).toBe('symlink');
  expect(kinds.resolve(REGULAR_FILE_TYPE)).toBe('file');
  expect(new SlashPathSeparatorNormalizer().name('a/b')).toBe('a/b');
  const selector = new NameFilterSelector();
  const all = [{ name: 'a' }, { name: 'b' }];
  expect(selector.select(all, NO_VALUE)).toEqual(all);
  expect(selector.select(all, ['b'])).toEqual([{ name: 'b' }]);
  expect(selector.select(all, ['c'])).toEqual([]);
});

it('names relative archive sources from bases and roots', (): void => {
  const namer = new RelativeArchiveSourceNamer();
  expect(namer.name(
    '/abs',
    '/base/sub/file',
    '/base',
    '/root',
  )).toBe('sub/file');
  expect(namer.name(
    '/abs',
    '/root/x/y',
    '/base',
    '/root',
  )).toBe('x/y');
  expect(namer.name(
    '/abs',
    '/other/z',
    '/base',
    '/root',
  )).toBe('z');
  expect(namer.name(
    '/abs',
    '/base',
    '/base',
    '/root',
  )).toBe('base');
});

it('keeps relative source requests and strips escaping paths', (): void => {
  const namer = new RelativeArchiveSourceNamer();
  expect(namer.name(
    'dir/file',
    '/x/y',
    '/root',
    '/root',
  )).toBe('dir/file');
  expect(namer.name(
    '../escape',
    '/root/final.txt',
    '/root',
    '/root',
  )).toBe('final.txt');
});

it('normalizes safe member names and rejects unsafe paths', (): void => {
  const names = new ArchiveMemberNameNormalizer();
  expect(names.normalize('/a\\b/./c')).toBe('a/b/c');
  expect(() => names.normalize('')).toThrow('Unsafe archive member');
  expect(() => names.normalize('../escape')).toThrow('Unsafe archive member');
  const paths = new ArchiveMemberPathResolver();
  expect(paths.resolve('a//b.txt')).toBe(path.join('a', 'b.txt'));
  expect(paths.resolve('a/b', STRIP_ONE_SEGMENT)).toBe('b');
  expect(paths.resolve('a', STRIP_TWO_SEGMENTS)).toBeUndefined();
  expect(() => paths.resolve('bad\0name')).toThrow('Blocked archive path');
  expect(() => paths.resolve('/abs')).toThrow('Blocked archive path');
  expect(() => paths.resolve('a/../b')).toThrow('Blocked archive path');
});

it('validates link targets and builds archive results', (): void => {
  const links = new RelativeLinkTargetChecker();
  expect(() => links.check('a/b')).not.toThrow();
  expect(() => links.check('')).toThrow('Blocked symlink target');
  expect(() => links.check('a\0b')).toThrow('Blocked symlink target');
  expect(() => links.check('/abs')).toThrow('Blocked symlink target');
  expect(() => links.check('a/../b')).toThrow('Blocked symlink target');
  const builder = new WorkspaceArchiveResultBuilder();
  const listed = builder.build(
    'x.tar',
    ['a', 'b'],
    true,
  );
  expect(listed.stdout.toString('utf8')).toBe('a\nb\n');
  expect(listed.metadata).toEqual({ archive: 'x.tar', members: ['a', 'b'] });
  expect(builder.build('x.tar', ['a']).stdout.toString('utf8')).toBe('');
});

it('selects deepest final directory plans', (): void => {
  const selector = new DeepestDirectoryPlanSelector();
  const plans = [
    plan('/r/a/b', 'directory'),
    plan('/r/a', 'directory'),
    plan('/r/a/b', 'file'),
    plan('/r/a/b', 'directory'),
  ];
  expect(selector.select(plans).map((entry): string => entry.target.full)).toEqual([
    '/r/a/b',
    '/r/a',
  ]);
});

it('allows symlink plans without collisions', (): void => {
  const links = new SymlinkCollisionChecker();
  expect(() => links.check([plan('/r/file', 'file')])).not.toThrow();
  expect(() => links.check([
    plan('/r/link', 'symlink'),
    plan('/r/other/deep/file', 'file'),
  ])).not.toThrow();
});

it('rejects symlink collisions and nested entries', (): void => {
  const links = new SymlinkCollisionChecker();
  expect(() => links.check([
    plan('/r/link', 'file'),
    plan('/r/link', 'symlink'),
  ])).toThrow('collides with a symlink member');
  const duplicateLink = [plan('/r/link', 'symlink'), plan('/r/link', 'symlink')];
  expect(() => links.check(duplicateLink)).toThrow('collides with a symlink member');
  expect(() => links.check([
    plan('/r/link', 'symlink'),
    plan('/r/link/child', 'file'),
  ])).toThrow('is beneath a symlink member');
});

it('checks plan permissions with ancestor boundaries', async (): Promise<void> => {
  const gate = new RecordingPermissionGate();
  const checker = new PlanPermissionChecker();
  await checker.check(gate, [
    plan('/r/dir', 'directory'),
    plan('/r/dir/file', 'file'),
  ], {
    boundary: '/r',
    target: target('/r'),
  });
  const [recorded] = gate.requests;
  expect(recorded).toEqual([
    { boundary: '/r/dir', target: target('/r/dir') },
    { boundary: '/r/dir', target: target('/r/dir/file') },
    { boundary: '/r', target: target('/r') },
  ]);
});

it('wraps filesystem errors with a stable code', async (): Promise<void> => {
  const runner = new FsErrorNormalizingRunner();
  expect(await runner.run(async (): Promise<string> => await Promise.resolve('ok'))).toBe('ok');
  await expect(runner.run(async (): Promise<never> => {
    await Promise.resolve();
    throw new Error('boom');
  })).rejects.toMatchObject({ code: 'io', message: 'boom' });
});
it('reads inline and streamed archive input bytes', async (): Promise<void> => {
  const reader = new ArchiveInputByteReader();
  expect((await reader.read({ input: 'text' }, {})).toString()).toBe('text');
  expect((await reader.read({ input: 'ignored' }, {
    stdin: chunkStream([Buffer.from('stdin')]),
  })).toString()).toBe('stdin');
  await expect(reader.read({}, {})).rejects.toMatchObject({ code: 'invalid' });
  await expect(reader.read({ input: NUMERIC_ARCHIVE_INPUT }, {})).rejects.toMatchObject({ code: 'invalid' });
});
