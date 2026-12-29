import { expect, it } from 'vitest';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

it('builds text, json, and binary results with optional metadata and exit codes', (): void => {
  const factory = new BufferResultFactory();
  const text: ToolResult = factory.text('hello');
  expect(text.stdout.toString('utf8')).toBe('hello');
  expect(text.metadata).toEqual({});
  expect('exitCode' in text).toBe(false);
  const failed: ToolResult = factory.text(
    'bad',
    { source: 'test' },
    ExitCodes.failure,
  );
  expect(failed.metadata).toEqual({ source: 'test' });
  expect(failed.exitCode).toBe(ExitCodes.failure);
  const json: ToolResult = factory.json({ ok: true });
  expect(json.stdout.toString('utf8')).toBe('{"ok":true}');
  const undefinedJson: ToolResult = factory.json(NO_VALUE);
  expect(undefinedJson.stdout.toString('utf8')).toBe('null');
  const binary: ToolResult = factory.binary(
    Buffer.from('bin'),
    { kind: 'raw' },
    ExitCodes.success,
  );
  expect(binary.stdout.toString('utf8')).toBe('bin');
  expect(binary.metadata).toEqual({ kind: 'raw' });
  expect(binary.exitCode).toBe(ExitCodes.success);
});
