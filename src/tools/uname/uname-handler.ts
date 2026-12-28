import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { NodeUnameReader } from './node-uname-reader.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { UnameInfo } from './uname-info.js';
import type { UnameInput } from './uname-input.js';
import type { UnameReader } from './uname-reader.js';
import { ZERO } from '@/core/support/numbers/zero.js';

type UnameColumn = readonly [keyof UnameInput, string];

const COLUMN_FLAGS: readonly (keyof UnameInput)[] = [
  'kernel',
  'machine',
  'nodename',
  'release',
  'version',
];

/** Executes the `uname` tool against an injectable OS info reader. */
export class UnameHandler implements ToolHandler<UnameInput> {
  private readonly reader: Ro<UnameReader>;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(reader: Ro<UnameReader> = new NodeUnameReader()) {
    this.reader = reader;
  }

  private static allFalse(input: Ro<UnameInput>): boolean {
    return COLUMN_FLAGS.every((flag: keyof UnameInput): boolean => !(input[flag] ?? false));
  }

  private static columns(info: Ro<UnameInfo>): readonly UnameColumn[] {
    return [
      ['kernel', info.kernel],
      ['nodename', info.nodename],
      ['release', info.release],
      ['version', info.version],
      ['machine', info.machine],
    ];
  }

  private static values(info: Ro<UnameInfo>, input: Ro<UnameInput>): string[] {
    const all: boolean = UnameHandler.allFalse(input);
    return UnameHandler.columns(info)
      .filter((entry: Ro<UnameColumn>): boolean => all || (input[entry[ZERO]] ?? false))
      .map((entry: Ro<UnameColumn>): string => entry[ONE]);
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<UnameInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const info: UnameInfo = this.reader.read();
    return this.results.text(`${UnameHandler.values(info, input).join(' ')}\n`, {});
  }
}
