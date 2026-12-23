import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  type ToolCase,
  toolCase,
} from '../cases.js';
import { makeSandbox, runSpec } from '../helpers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { describe } from 'vitest';
import { magic1 } from '../magic-numbers.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { tarTool } from '../../src/tools/tar.js';

/**
 * Creates a sandbox with the archive fixture file.
 *
 * @returns The case context.
 */
const setup = async function setup(): Promise<CaseContext> {
  const { root, sb }: CaseContext = await makeSandbox('fs-archive-parity-');
  await fs.writeFile(path.join(root, 'data.txt'), 'streamed\n');
  return { root, sb };
};

describe('archive stream input', (): void => {
  const TAR_STREAM: object = {
    archive: 'stream.tar',
    input: 'hello',
    member: 'hello.txt',
    mode: 'create',
  };
  const ZIP_STREAM: object = {
    archive: 'stream.zip',
    input: 'hello',
    member: 'hello.txt',
  };
  const TAR_PIPE: object = {
    stages: [
      { args: { paths: ['data.txt'] }, tool: 'cat' },
      {
        args: {
          archive: 'pipe.tar',
          member: 'data.txt',
          mode: 'create',
        },
        tool: 'tar',
      },
    ],
  };
  const ZIP_PIPE: object = {
    stages: [
      { args: { paths: ['data.txt'] }, tool: 'cat' },
      { args: { archive: 'pipe.zip', member: 'data.txt' }, tool: 'zip' },
    ],
  };

  const textCases: readonly ToolCase[] = [
    toolCase(
      'creates a tar archive from input text',
      tarTool,
      TAR_STREAM,
    ),
    toolCase(
      'lists the tar archive created from input text',
      tarTool,
      { archive: 'stream.tar', mode: 'list' },
      {
        before: async (context: DeepReadonly<CaseContext>): Promise<void> => {
          await runSpec(
            tarTool,
            TAR_STREAM,
            context.sb,
          );
        },
        stdoutContains: 'hello.txt',
      },
    ),
    toolCase(
      'lists the zip archive created from input text',
      unzipTool,
      { archive: 'stream.zip', mode: 'list' },
      {
        before: async (context: DeepReadonly<CaseContext>): Promise<void> => {
          await runSpec(
            zipTool,
            ZIP_STREAM,
            context.sb,
          );
        },
        stdoutContains: 'hello.txt',
      },
    ),
    toolCase(
      'tar rejects create without input text',
      tarTool,
      { archive: 'bad.tar', mode: 'create' },
      'invalid',
    ),
    toolCase(
      'zip rejects create without input text',
      zipTool,
      { archive: 'bad.zip' },
      'invalid',
    ),
    toolCase(
      'tar rejects an empty member name',
      tarTool,
      {
        archive: 'bad.tar',
        input: 'x',
        member: '',
        mode: 'create',
      },
      'invalid',
    ),
    toolCase(
      'zip rejects an empty member name',
      zipTool,
      {
        archive: 'bad.zip',
        input: 'x',
        member: '',
      },
      'invalid',
    ),
    toolCase(
      'zip defaults to a single member',
      zipTool,
      { archive: 'default.zip', input: 'x' },
      { metadata: { members: magic1 } },
    ),
    toolCase(
      'tar defaults a verbose member name to stdin',
      tarTool,
      {
        archive: 'default.tgz',
        input: 'x',
        mode: 'create',
        verbose: true,
      },
      { stdoutContains: 'stdin' },
    ),
    toolCase(
      'creates a zip archive from input text',
      zipTool,
      ZIP_STREAM,
    ),
  ];
  const pipeCases: readonly ToolCase[] = [
    toolCase(
      'lists the piped tar archive',
      tarTool,
      { archive: 'pipe.tar', mode: 'list' },
      {
        before: async (context: DeepReadonly<CaseContext>): Promise<void> => {
          await runSpec(
            pipeTool,
            TAR_PIPE,
            context.sb,
          );
        },
        stdoutContains: 'data.txt',
      },
    ),
    toolCase(
      'pipes cat into tar',
      pipeTool,
      TAR_PIPE,
    ),
    toolCase(
      'lists the piped zip archive',
      unzipTool,
      { archive: 'pipe.zip', mode: 'list' },
      {
        before: async (context: DeepReadonly<CaseContext>): Promise<void> => {
          await runSpec(
            pipeTool,
            ZIP_PIPE,
            context.sb,
          );
        },
        file: { content: 'streamed\n', path: 'data.txt' },
        stdoutContains: 'data.txt',
      },
    ),
    toolCase(
      'pipes cat into zip',
      pipeTool,
      ZIP_PIPE,
    ),
  ];

  defineToolCases(
    'creates tar and zip archives from text input',
    setup,
    textCases,
  );
  defineToolCases(
    'feeds tar and zip from a pipe',
    setup,
    pipeCases,
  );
});
