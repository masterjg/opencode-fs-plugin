import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  load,
  type Loaded,
  type TestCase,
  testCase,
  type ToolResult,
} from './plugin-support-harness.js';
import {
  runTool,
  runToolRequest,
  type ToolRequest,
} from './plugin-support-tools.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';
import { withProperty } from '../values.js';

const runLoaded = async (name: string, input: unknown): Promise<ToolResult> => {
  const { editor }: Loaded = await load();
  const request: ToolRequest = { input, name };
  return await runToolRequest(editor, request);
};

const mkdirCase = testCase('executes mkdir and returns model-visible content', async (): Promise<void> => {
  const loaded: Loaded = await load();
  const request: ToolRequest = { input: { path: 'one', verbose: true }, name: 'mkdir' };
  const result: ToolResult = await runToolRequest(loaded.editor, request);
  expect(result.content).toContain('Directory created');
  expect(result.metadata.ok).toBe(true);
  expect(await pathExists(path.join(loaded.root, 'one'))).toBe(true);
});

const executionCases = [
  mkdirCase,
  testCase('returns an ERROR result for invalid arguments', async (): Promise<void> => {
    const result: ToolResult = await runLoaded('mkdir', { path: '' });
    expect(result.content).toMatch(/^ERROR:/u);
    expect(result.metadata).toMatchObject({ code: 'invalid', ok: false });
  }),
  testCase('rejects malformed envVars without echoing the key or value', async (): Promise<void> => {
    const { editor, permissionRequests }: Loaded = await load();
    const result: ToolResult = await runTool(editor, 'command', {
      ...{ args: ['-e', "process.stdout.write('ran')"], command: 'node' },
      ...{ envVars: { ...withProperty('TOPSECRET\nKEY', { ...withProperty('TOPSECRETVALUE', true) }) } },
    });
    expect(result.content).toMatch(/^ERROR:/u);
    expect(result.content).not.toContain('TOPSECRET');
    expect(result.content).not.toContain('TOPSECRETVALUE');
    expect(result.metadata).toMatchObject({ code: 'invalid', ok: false });
    expect(permissionRequests).toEqual([]);
  }),
  testCase('returns a BLOCKED result for sandbox hard stops', async (): Promise<void> => {
    const result: ToolResult = await runLoaded('rm', { paths: ['.'], recursive: true });
    expect(result.content).toMatch(/^BLOCKED:/u);
    expect(result.metadata).toMatchObject({ blocked: true, code: 'outside' });
  }),
  testCase('executes a pipe with per-stage permission gates', async (): Promise<void> => {
    const result: ToolResult = await runLoaded('pipe', {
      input: 'b\na\n',
      stages: [{ tool: 'sort' }, { tool: 'uniq' }],
    });
    expect(result.content).toBe('a\nb\n');
    expect(result.metadata.ok).toBe(true);
  }),
  testCase('gates an internal target by its sandbox-relative resource', async (): Promise<void> => {
    const {
      root,
      editor,
      permissionRequests,
    }: Loaded = await load();
    await fs.writeFile(path.join(root, 'resource.txt'), 'x');
    const request: ToolRequest = { input: { path: 'resource.txt' }, name: 'stat' };
    const result: ToolResult = await runToolRequest(editor, request);
    expect(result.metadata.ok).toBe(true);
    expect(permissionRequests).toEqual([
      expect.objectContaining({ action: 'fs_stat', resources: ['resource.txt'] }),
    ]);
  }),
] satisfies readonly TestCase[];

export const EXECUTION_CASES: readonly TestCase[] = executionCases;
