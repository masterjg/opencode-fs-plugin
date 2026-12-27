import { CurlHandler } from './curl/curl-handler.js';
import type { CurlInput } from './curl/curl-input.js';
import { CurlSchema } from './curl/curl-schema.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Make an HTTP(S) request and either return the body or stream it to a file (`output`). '
  + 'Uses structured options, not curl CLI flags. Supports methods, headers, a text or JSON body, redirects, '
  + 'timeouts, `maxBytes`, and `checksum` verification. Usable as a `pipe` source.';
const MUTATES: boolean = true;
const NAME: string = 'curl';
const PIPEABLE: PipeMode = 'source';

/** Tool specification for the `curl` HTTP(S) fetch tool. */
export class CurlTool implements ToolSpec<CurlInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: CurlHandler = new CurlHandler();

  public constructor() {
    this.schema = new CurlSchema().schema;
  }

  public readonly run: ToolHandler<CurlInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<CurlInput>,
  ): Promise<ToolResult> => await this.handler.execute(ctx, input);
}
