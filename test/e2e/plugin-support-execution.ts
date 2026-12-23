import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  load,
  type Loaded,
  type TestCase,
  type ToolResult,
} from './plugin-support-harness.js';
import { namedKey63, namedKey64 } from '../named-keys.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';
import { runTool } from './plugin-support-tools.js';

export const EXECUTION_CASES: readonly TestCase[] = [
  {
    name: 'executes mkdir and returns model-visible content',
    run: async (): Promise<void> => {
      const { root, editor }: Loaded = await load();
      const result: ToolResult = await runTool(
        editor,
        'mkdir',
        { path: 'one', verbose: true },
      );
      expect(result.content).toContain('Directory created');
      expect(result.metadata.ok).toBe(true);
      expect(await pathExists(path.join(root, 'one'))).toBe(true);
    },
  },
  {
    name: 'returns an ERROR result for invalid arguments',
    run: async (): Promise<void> => {
      const { editor }: Loaded = await load();
      const result: ToolResult = await runTool(
        editor,
        'mkdir',
        { path: '' },
      );
      expect(result.content).toMatch(/^ERROR:/u);
      expect(result.metadata).toMatchObject({ code: 'invalid', ok: false });
    },
  },
  {
    name: 'rejects malformed envVars without echoing the key or value',
    run: async (): Promise<void> => {
      const { editor, permissionRequests }: Loaded = await load();
      const result: ToolResult = await runTool(editor, 'command', {
        args: ['-e', "process.stdout.write('ran')"],
        command: 'node',
        envVars: { [namedKey63]: { [namedKey64]: true } },
      });
      expect(result.content).toMatch(/^ERROR:/u);
      expect(result.content).not.toContain('TOPSECRET');
      expect(result.content).not.toContain('TOPSECRETVALUE');
      expect(result.metadata).toMatchObject({ code: 'invalid', ok: false });
      expect(permissionRequests).toEqual([]);
    },
  },
  {
    name: 'returns a BLOCKED result for sandbox hard stops',
    run: async (): Promise<void> => {
      const { editor }: Loaded = await load();
      const result: ToolResult = await runTool(
        editor,
        'rm',
        { paths: ['.'], recursive: true },
      );
      expect(result.content).toMatch(/^BLOCKED:/u);
      expect(result.metadata).toMatchObject({ blocked: true, code: 'outside' });
    },
  },
  {
    name: 'executes a pipe with per-stage permission gates',
    run: async (): Promise<void> => {
      const { editor }: Loaded = await load();
      const result: ToolResult = await runTool(editor, 'pipe', {
        input: 'b\na\n',
        stages: [{ tool: 'sort' }, { tool: 'uniq' }],
      });
      expect(result.content).toBe('a\nb\n');
      expect(result.metadata.ok).toBe(true);
    },
  },
  {
    name: 'gates an internal target by its sandbox-relative resource',
    run: async (): Promise<void> => {
      const {
        root,
        editor,
        permissionRequests,
      }: Loaded = await load();
      const file: string = path.join(root, 'resource.txt');
      await fs.writeFile(file, 'x');
      const result: ToolResult = await runTool(
        editor,
        'stat',
        { path: 'resource.txt' },
      );
      expect(result.metadata.ok).toBe(true);
      expect(permissionRequests).toEqual([
        expect.objectContaining({
          action: 'fs_stat',
          resources: ['resource.txt'],
        }),
      ]);
    },
  },
];
