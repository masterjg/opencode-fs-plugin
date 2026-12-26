import { expect, it } from 'vitest';
import { DefaultResultRenderer } from '../../../../src/core/execution/format/default-result-renderer.js';
import { FsError } from '../../../../src/core/support/errors/fs-error.js';
import { ONE } from '../../../../src/core/support/numbers/one.js';
import type { RenderedResult } from '../../../../src/core/contracts/rendered-result.js';
import { ZERO } from '../../../../src/core/support/numbers/zero.js';

const renderer = new DefaultResultRenderer();
const BINARY: Buffer = Buffer.from('010002', 'hex');

it('renders empty, text, and binary results with metadata', (): void => {
  const empty: RenderedResult = renderer.render({ metadata: {}, stdout: Buffer.alloc(ZERO) });
  expect(empty).toEqual({ content: '', metadata: { exitCode: ZERO, ok: true } });
  const plain: RenderedResult = renderer.render({ metadata: {}, stdout: Buffer.from('hello') });
  expect(plain.content).toBe('hello');
  expect(plain.metadata).toEqual({
    bytes: 'hello'.length,
    exitCode: ZERO,
    ok: true,
  });
  const failed: RenderedResult = renderer.render({
    exitCode: ONE,
    metadata: {},
    stderr: '',
    stdout: Buffer.from('x'),
  });
  expect(failed.metadata).toEqual({
    bytes: ONE,
    exitCode: ONE,
    ok: false,
  });
  const binary: RenderedResult = renderer.render({ metadata: {}, stdout: BINARY });
  expect(binary.content).toBe(BINARY.toString('base64'));
  expect(binary.metadata).toEqual({
    bytes: BINARY.length,
    encoding: 'base64',
    exitCode: ZERO,
    ok: true,
  });
});

it('renders stderr with and without a separating newline', (): void => {
  const joined: RenderedResult = renderer.render({
    metadata: {},
    stderr: 'warn',
    stdout: Buffer.from('hello'),
  });
  expect(joined.content).toBe('hello\n[stderr]\nwarn');
  expect(joined.metadata.stderr).toBe('warn');
  const trailing: RenderedResult = renderer.render({
    metadata: {},
    stderr: 'warn',
    stdout: Buffer.from('hello\n'),
  });
  expect(trailing.content).toBe('hello\n[stderr]\nwarn');
  const emptyStderr: RenderedResult = renderer.render({
    metadata: {},
    stderr: '',
    stdout: Buffer.from('hello'),
  });
  expect(emptyStderr.content).toBe('hello');
  expect('stderr' in emptyStderr.metadata).toBe(false);
});

it('renders coded failures as error or blocked responses', (): void => {
  const error = new FsError('bad', 'io');
  const failed: RenderedResult = renderer.renderError(error);
  expect(failed).toEqual({
    content: 'ERROR: bad',
    metadata: {
      blocked: false,
      code: 'io',
      exitCode: ONE,
      ok: false,
    },
  });
  const explicit: RenderedResult = renderer.renderError(error, false);
  expect(explicit.metadata.blocked).toBe(false);
  const blocked: RenderedResult = renderer.renderError(new FsError('no', 'outside'), true);
  expect(blocked).toEqual({
    content: 'BLOCKED: no',
    metadata: {
      blocked: true,
      code: 'outside',
      exitCode: ONE,
      ok: false,
    },
  });
});
