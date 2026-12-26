import { expect, it } from 'vitest';
import { DefaultResultFactory } from '../../../src/core/execution/default-result-factory.js';
import { NO_VALUE } from '../../../src/core/support/absent/no-value.js';
import { ONE } from '../../../src/core/support/numbers/one.js';
import type { ToolResult } from '../../../src/core/contracts/tool-result.js';
import { ZERO } from '../../../src/core/support/numbers/zero.js';

it('builds text, json, and binary results with optional metadata and exit codes', (): void => {
  const factory = new DefaultResultFactory();
  const text: ToolResult = factory.text('hello');
  expect(text.stdout.toString('utf8')).toBe('hello');
  expect(text.metadata).toEqual({});
  expect('exitCode' in text).toBe(false);
  const failed: ToolResult = factory.text(
    'bad',
    { source: 'test' },
    ONE,
  );
  expect(failed.metadata).toEqual({ source: 'test' });
  expect(failed.exitCode).toBe(ONE);
  const json: ToolResult = factory.json({ ok: true });
  expect(json.stdout.toString('utf8')).toBe('{"ok":true}');
  const undefinedJson: ToolResult = factory.json(NO_VALUE);
  expect(undefinedJson.stdout.toString('utf8')).toBe('null');
  const binary: ToolResult = factory.binary(
    Buffer.from('bin'),
    { kind: 'raw' },
    ZERO,
  );
  expect(binary.stdout.toString('utf8')).toBe('bin');
  expect(binary.metadata).toEqual({ kind: 'raw' });
  expect(binary.exitCode).toBe(ZERO);
});
