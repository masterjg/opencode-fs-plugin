import type { Fixture as ArchiveFixture } from '@support/tools/archive/fixture.js';
import type { BoundTool } from '@support/tool/bound-tool.js';
import { expect } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

interface CreateOptions {
  readonly input?: string;
  readonly member?: string;
  readonly paths?: readonly string[];
  readonly verbose?: boolean;
}

interface CreateInput {
  readonly archive: string;
  readonly input?: string;
  readonly member?: string;
  readonly mode: 'create';
  readonly paths?: readonly string[];
  readonly verbose?: boolean;
}

interface ExtractInput {
  readonly archive: string;
  readonly directory: string;
  readonly mode: 'extract';
}

interface ListOptions {
  readonly members?: readonly string[];
  readonly verbose?: boolean;
}

interface ListInput {
  readonly archive: string;
  readonly members?: readonly string[];
  readonly mode: 'list';
  readonly verbose?: boolean;
}

const bind = <I>(
  fixture: Ro<ArchiveFixture>,
  tool: Ro<ToolSpec<I>>,
): BoundTool<I> => ({
  invoke: async (input: Ro<I>): Promise<ToolResult> => await fixture.invoke(tool, input),
  rejects: async (input: Ro<I>, code: string): Promise<void> => {
    await expect(fixture.invoke(tool, input)).rejects.toMatchObject({ code });
  },
});

const createInput = (
  archive: string,
  options: Ro<CreateOptions> = {},
): CreateInput => ({
  archive,
  ...typeof options.input === 'undefined' ? {} : { input: options.input },
  ...typeof options.member === 'undefined' ? {} : { member: options.member },
  mode: 'create',
  ...typeof options.paths === 'undefined' ? {} : { paths: options.paths },
  ...typeof options.verbose === 'undefined' ? {} : { verbose: options.verbose },
});

const extractInput = (archive: string, directory: string): ExtractInput => ({
  archive,
  directory,
  mode: 'extract',
});

const listInput = (archive: string, options: Ro<ListOptions> = {}): ListInput => ({
  archive,
  ...typeof options.members === 'undefined' ? {} : { members: options.members },
  mode: 'list',
  ...typeof options.verbose === 'undefined' ? {} : { verbose: options.verbose },
});

const seedInputs = async (fixture: Ro<ArchiveFixture>, nested: boolean): Promise<void> => {
  const sub: string = nested ? 'dir/sub/b.txt' : 'dir/sub.txt';

  const target: string = nested ? 'sub/b.txt' : 'sub.txt';
  await fixture.write('a.txt', 'alpha\n');
  await fixture.write(sub, 'beta\n');
  await fixture.link('dir/link', target);
};

const seedWalk = async (fixture: Ro<ArchiveFixture>): Promise<void> => {
  await fixture.write('walk/a.txt', 'a');
  await fixture.write('walk/sub/b.txt', 'b');
  await fixture.write('walk/.dot', 'd');
};

const zipBytes = async (fixture: Ro<ArchiveFixture>): Promise<Buffer> => {
  await fixture.write('a.txt', 'alpha\n');
  await fixture.invoke(new ZipTool(), { archive: 'out.zip', paths: ['a.txt'] });
  return await fixture.readBytes('out.zip');
};

/** Shared archive tool invocation, input, and fixture helpers. */
export const toolSupport = {
  bind,
  createInput,
  extractInput,
  listInput,
  seedInputs,
  seedWalk,
  zipBytes,
};
