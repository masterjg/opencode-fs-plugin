import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { UnameHandler } from './uname/uname-handler.js';
import type { UnameInput } from './uname/uname-input.js';
import { UnameSchema } from './uname/uname-schema.js';

const DESCRIPTION = 'Print system information (`-s`, `-n`, `-r`, `-v`, `-m`); default is all fields.';
const MUTATES = false;
const NAME = 'uname';
const PIPEABLE: PipeMode = false;

interface UnameTextValues {
  readonly description: string;
  readonly name: string;
}

interface UnameFlagValues {
  readonly mutates: boolean;
  readonly pipeable: PipeMode;
}

/** Tool specification for the `uname` service tool. */
export class UnameTool implements ToolSpec<UnameInput> {
  public readonly schema: TSchema = new UnameSchema().schema;

  private readonly flags: UnameFlagValues = {
    mutates: MUTATES,
    pipeable: PIPEABLE,
  };

  private readonly handler: UnameHandler = new UnameHandler();

  private readonly values: UnameTextValues = {
    description: DESCRIPTION,
    name: NAME,
  };

  public get description(): string {
    return this.values.description;
  }

  public get mutates(): boolean {
    return this.flags.mutates;
  }

  public get name(): string {
    return this.values.name;
  }

  public get pipeable(): PipeMode {
    return this.flags.pipeable;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<UnameInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
