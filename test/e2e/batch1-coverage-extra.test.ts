import { defineToolCases, toolCase } from '../cases.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import {
  magic0,
  magic1,
  magic10,
  magic2,
  magic4,
} from '../magic-numbers.js';
import { chownTool } from '../../src/tools/chown.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { dateTool } from '../../src/tools/date.js';
import { ddTool } from '../../src/tools/dd.js';
import { expect } from 'vitest';
import { findmntTool } from '../../src/tools/findmnt.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import { psTool } from '../../src/tools/ps.js';
import { splitTool } from '../../src/tools/split.js';
import { syncTool } from '../../src/tools/sync.js';

defineToolCases('option and error branches', setup, [
  toolCase(
    'covers date styles, ps misses and chown non-directories: utc date',
    dateTool,
    {
      format: 'date',
      utc: true,
      value: '@0',
    },
    { stdoutContains: '1970' },
  ),
  toolCase(
    'covers date styles, ps misses and chown non-directories: local date',
    dateTool,
    { format: 'date', value: '@0' },
    { check: (result): void => expect(result.result.stdout.toString().length).toBeGreaterThan(magic0) },
  ),
  toolCase(
    'covers date styles, ps misses and chown non-directories: ps miss',
    psTool,
    { command: 'definitely-not-running-xyz' },
    { metadata: { processes: magic0 } },
  ),
  toolCase(
    'covers date styles, ps misses and chown non-directories: chown recursive',
    chownTool,
    {
      paths: ['file'],
      recursive: true,
      uid: process.getuid?.() ?? magic0,
    },
    { before: FIXTURES.one('file', 'x'), metadata: { changed: magic1 } },
  ),
  toolCase(
    'covers mount, split and dd edge paths: mountpoint',
    mountpointTool,
    { paths: ['/'], quiet: true },
    { exitCode: magic0 },
  ),
  toolCase(
    'covers mount, split and dd edge paths: findmnt',
    findmntTool,
    { noHeader: true, paths: ['/tmp'] },
    { check: (result): void => expect(result.result.metadata.mounts).toBeGreaterThanOrEqual(magic0) },
  ),
  toolCase(
    'covers mount, split and dd edge paths: split default prefix',
    splitTool,
    { input: 'data', lines: magic1 },
    { before: FIXTURES.one('data', 'a\nb\n'), metadata: { files: ['xaa', 'xab'] } },
  ),
  toolCase(
    'covers mount, split and dd edge paths: split stdin',
    splitTool,
    { lines: magic1, prefix: 'p' },
    { metadata: { chunks: magic2 }, stdin: '1\n2\n' },
  ),
  toolCase(
    'covers mount, split and dd edge paths: dd seek',
    ddTool,
    {
      blockSize: magic2,
      count: magic1,
      input: 'data',
      seek: magic1,
    },
    {
      before: FIXTURES.one('data', 'a\nb\n'),
      check: (result): void => expect(result.result.stdout.subarray(magic0, magic2)).toEqual(Buffer.alloc(magic2)),
    },
  ),
  toolCase(
    'covers mount, split and dd edge paths: dd past end',
    ddTool,
    {
      blockSize: magic4,
      input: 'data',
      skip: magic10,
    },
    { before: FIXTURES.one('data', 'a\nb\n'), metadata: { bytes: magic0 } },
  ),
  toolCase(
    'covers mount, split and dd edge paths: dd missing input',
    ddTool,
    { input: 'missing' },
    'not-found',
  ),
  toolCase(
    'covers default sync and verbose cpio extraction: sync',
    syncTool,
    {},
    { before: FIXTURES.one('seed', 'x'), metadata: { synced: magic1 } },
  ),
  toolCase(
    'covers default sync and verbose cpio extraction: cpio verbose extract',
    cpioTool,
    {
      archive: 'a.cpio',
      directory: 'out',
      mode: 'extract',
      verbose: true,
    },
    { before: FIXTURES.archive, stdoutEquals: 'm\n' },
  ),
]);
