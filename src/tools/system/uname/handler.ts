import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { NodeUnameReader } from '@/tools/system/uname/node-uname-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Info as UnameInfo } from '@/tools/system/uname/info.js';
import type { Input as UnameInput } from '@/tools/system/uname/input.js';
import type { Reader as UnameReader } from '@/tools/system/uname/reader.js';

type UnameColumn = readonly [keyof UnameInput, string];

const COLUMN_FLAGS: readonly (keyof UnameInput)[] = [
  'kernel',
  'machine',
  'nodename',
  'release',
  'version',
];

/** Executes the `uname` tool against an injectable OS info reader. */
export class Handler implements ToolHandler<UnameInput> {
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
    const all: boolean = Handler.allFalse(input);
    return Handler.columns(info)
      .filter((entry: Ro<UnameColumn>): boolean => all || (input[entry[SequenceIndexes.first]] ?? false))
      .map((entry: Ro<UnameColumn>): string => entry[SequenceIndexes.next]);
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<UnameInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const info: UnameInfo = this.reader.read();
    return this.results.text(`${Handler.values(info, input).join(' ')}\n`, {});
  }
}
