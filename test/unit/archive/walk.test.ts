import * as path from 'node:path';
import { expect, it } from 'vitest';
import type { Fixture as ArchiveFixture } from '@support/tools/archive/fixture.js';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { toolSupport as archiveToolSupport } from '@support/tools/archive/tool-support.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ConcurrentArchiveMemberWalker } from '@/core/archive/members/concurrent-archive-member-walker.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { SourceArchivePermissionChecker } from '@/core/archive/checks/source-archive-permission-checker.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

const PERMISSION_REQUEST_COUNT = 3;

const ROOT_BOUNDARY_INDEX = 2;

const SERIAL_CONCURRENCY = 1;

/**
 * Handles the source member operation.
 *
 * @param fixture The fixture input.
 * @param relative The relative input.
 * @returns The resulting value.
 */
const sourceMember = async (
  fixture: Ro<ArchiveFixture>,
  relative: string,
): Promise<SourceMember> => ({
  full: path.join(fixture.root, relative),
  name: relative,
  stats: await fixture.lstat(relative),
});

it('walks archive members with bounded concurrency', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await archiveToolSupport.seedWalk(fixture);
    const walker = new ConcurrentArchiveMemberWalker(fixture.runtime);
    const all = await walker.walk(path.join(fixture.root, 'walk'), 'top', {
      concurrency: SERIAL_CONCURRENCY,
      signal: fixture.ctx.signal,
    });
    const names = all.map((entry: Ro<SourceMember>): string => entry.name);
    expect(names).toEqual(expect.arrayContaining([
      'top/a.txt',
      'top/sub/b.txt',
      'top/.dot',
    ]));
  });
});

it('filters walked archive members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const walker = new ConcurrentArchiveMemberWalker(fixture.runtime);
    await archiveToolSupport.seedWalk(fixture);
    const filtered = await walker.walk(path.join(fixture.root, 'walk'), 'top', {
      concurrency: SERIAL_CONCURRENCY,

      /**
       * Handles the include operation.
       *
       * @param entry The entry input.
       * @param member The member input.
       * @returns The resulting value.
       */
      include: (entry: Ro<WalkEntry>, member: string): boolean => entry.path.length > CollectionSizes.empty
        && !member.endsWith('b.txt'),
      signal: fixture.ctx.signal,
    });
    const names = filtered.map((entry: Ro<SourceMember>): string => entry.name);
    expect(names).not.toContain('top/sub/b.txt');
  });
});

it('checks source permissions with archive boundaries', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('walk/a.txt', 'a');
    const members: SourceMember[] = [
      await sourceMember(fixture, 'walk'),
      await sourceMember(fixture, 'walk/a.txt'),
    ];
    const archive = await fixture.sandbox.resolveForWrite('out.tar');
    const checker = new SourceArchivePermissionChecker();
    await checker.check(
      fixture.ctx,
      members,
      archive,
    );
    const { requests } = fixture.permission;
    const last = requests.at(SequenceIndexes.previous) ?? [];
    expect(last).toHaveLength(PERMISSION_REQUEST_COUNT);
    expect(last.at(SequenceIndexes.first)?.boundary).toBe(path.join(fixture.root, 'walk'));
    expect(last.at(SequenceIndexes.next)?.boundary).toBe(path.join(fixture.root, 'walk'));
    expect(last.at(ROOT_BOUNDARY_INDEX)?.boundary).toBe(fixture.root);
  });
});
