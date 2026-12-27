import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { UptimeHandler } from './uptime/uptime-handler.js';
import type { UptimeInput } from './uptime/uptime-input.js';
import { UptimeSchema } from './uptime/uptime-schema.js';

const DESCRIPTION: string = 'Print system uptime in seconds or human-readable form, optionally with load averages.';
const MUTATES: boolean = false;
const NAME: string = 'uptime';
const PIPEABLE: PipeMode = false;

interface UptimeToolMetadata {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
}

/** Tool specification for the `uptime` service tool. */
export class UptimeTool implements ToolSpec<UptimeInput> {
  public readonly schema: TSchema = new UptimeSchema().schema;

  private readonly handler: UptimeHandler = new UptimeHandler();

  private readonly metadata: UptimeToolMetadata = {
    description: DESCRIPTION,
    mutates: MUTATES,
    name: NAME,
    pipeable: PIPEABLE,
  };

  public get description(): string {
    return this.metadata.description;
  }

  public get mutates(): boolean {
    return this.metadata.mutates;
  }

  public get name(): string {
    return this.metadata.name;
  }

  public get pipeable(): PipeMode {
    return this.metadata.pipeable;
  }

  public async run(ctx: Ro<RunContext>, input: Ro<UptimeInput>): Promise<ToolResult> {
    return await this.handler.execute(ctx, input);
  }
}
