import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import { resultRendererFixtures } from '@support/execution/result-renderer-fixtures.js';

it('renders empty, text, and failed results with metadata', (): void => {
  const empty: RenderedResult = resultRendererFixtures.renderer.render({
    metadata: {},
    stdout: Buffer.alloc(CollectionSizes.empty),
  });
  expect(empty).toEqual({ content: '', metadata: { exitCode: ExitCodes.success, ok: true } });
  const plain: RenderedResult = resultRendererFixtures.renderer.render({ metadata: {}, stdout: Buffer.from('hello') });
  expect(plain.content).toBe('hello');
  expect(plain.metadata).toEqual({
    bytes: 'hello'.length,
    exitCode: ExitCodes.success,
    ok: true,
  });
  const failed: RenderedResult = resultRendererFixtures.renderer.render({
    exitCode: ExitCodes.failure,
    metadata: {},
    stderr: '',
    stdout: Buffer.from('x'),
  });
  expect(failed.metadata).toEqual({
    bytes: CollectionSizes.single,
    exitCode: ExitCodes.failure,
    ok: false,
  });
});

it('renders binary results as base64 metadata', (): void => {
  const binary: RenderedResult = resultRendererFixtures.renderer.render({
    metadata: {},
    stdout: resultRendererFixtures.binary,
  });
  expect(binary.content).toBe(resultRendererFixtures.binary.toString('base64'));
  expect(binary.metadata).toEqual({
    bytes: resultRendererFixtures.binary.length,
    encoding: 'base64',
    exitCode: ExitCodes.success,
    ok: true,
  });
});

it('renders stderr with and without a separating newline', (): void => {
  const joined: RenderedResult = resultRendererFixtures.renderer.render({
    metadata: {},
    stderr: 'warn',
    stdout: Buffer.from('hello'),
  });
  expect(joined.content).toBe('hello\n[stderr]\nwarn');
  expect(joined.metadata.stderr).toBe('warn');
  const trailing: RenderedResult = resultRendererFixtures.renderer.render({
    metadata: {},
    stderr: 'warn',
    stdout: Buffer.from('hello\n'),
  });
  expect(trailing.content).toBe('hello\n[stderr]\nwarn');
  const emptyStderr: RenderedResult = resultRendererFixtures.renderer.render({
    metadata: {},
    stderr: '',
    stdout: Buffer.from('hello'),
  });
  expect(emptyStderr.content).toBe('hello');
  expect('stderr' in emptyStderr.metadata).toBe(false);
});

it('renders coded failures as error or blocked responses', (): void => {
  const error = new FsError('bad', 'io');
  const failed: RenderedResult = resultRendererFixtures.renderer.renderError(error);
  expect(failed).toEqual({
    content: 'ERROR: bad',
    metadata: {
      blocked: false,
      code: 'io',
      exitCode: ExitCodes.failure,
      ok: false,
    },
  });
  const explicit: RenderedResult = resultRendererFixtures.renderer.renderError(error, false);
  expect(explicit.metadata.blocked).toBe(false);
  const blocked: RenderedResult = resultRendererFixtures.renderer.renderError(new FsError('no', 'outside'), true);
  expect(blocked).toEqual({
    content: 'BLOCKED: no',
    metadata: {
      blocked: true,
      code: 'outside',
      exitCode: ExitCodes.failure,
      ok: false,
    },
  });
});
