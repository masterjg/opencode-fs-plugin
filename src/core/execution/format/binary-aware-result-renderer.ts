import type { Buf } from '../../support/readonly/buf.js';
import type { CodedError } from '../../support/errors/coded-error.js';
import { ONE } from '../../support/numbers/one.js';
import type { RenderedResult } from '../../contracts/rendered-result.js';
import type { ResultRenderer } from '../../contracts/result-renderer.js';
import type { Ro } from '../../support/readonly/ro.js';
import { TEN } from '../../support/numbers/ten.js';
import type { ToolExitCode } from '../../contracts/tool-exit-code.js';
import type { ToolResult } from '../../contracts/tool-result.js';
import { ZERO } from '../../support/numbers/zero.js';

/** Result renderer for UTF-8 output, stderr, and binary Base64 failures. */
export class BinaryAwareResultRenderer implements ResultRenderer {
  private readonly binaryProbeLength: number = (ONE + ONE) ** (TEN + ONE + ONE + ONE);

  private readonly failureExitCode: ToolExitCode = ONE;

  private readonly successExitCode: ToolExitCode = ZERO;

  public render(result: Ro<ToolResult>): RenderedResult {
    const metadata: Record<string, unknown> = this.metadataFor(result);
    const stderr: string | undefined = result.stderr;
    if (typeof stderr !== 'undefined' && stderr.length > ZERO) {
      metadata.stderr = stderr;
    }
    if (result.stdout.length === ZERO) {
      return { content: '', metadata };
    }
    metadata.bytes = result.stdout.length;
    const output = this.renderOutput(result.stdout, stderr);
    if (output.binary) {
      metadata.encoding = 'base64';
    }
    return { content: output.content, metadata };
  }

  public renderError(error: Ro<CodedError>, blocked: boolean = false): RenderedResult {
    return {
      content: `${blocked ? 'BLOCKED' : 'ERROR'}: ${error.message}`,
      metadata: {
        blocked,
        code: error.code,
        exitCode: this.failureExitCode,
        ok: false,
      },
    };
  }

  private isBinary(buffer: Buf): boolean {
    const length: number = Math.min(buffer.length, this.binaryProbeLength);
    for (let index: number = ZERO; index < length; index += ONE) {
      if (buffer[index] === ZERO) {
        return true;
      }
    }
    return false;
  }

  private metadataFor(result: Ro<ToolResult>): Record<string, unknown> {
    const exitCode: ToolExitCode = result.exitCode ?? this.successExitCode;
    return {
      ...result.metadata,
      exitCode,
      ok: exitCode === this.successExitCode,
    };
  }

  private renderOutput(
    stdout: Buf,
    stderr: string | undefined,
  ): { readonly binary: boolean; readonly content: string } {
    if (this.isBinary(stdout)) {
      return { binary: true, content: stdout.toString('base64') };
    }
    const content: string = stdout.toString('utf8');
    if (typeof stderr === 'undefined' || stderr.length === ZERO) {
      return { binary: false, content };
    }
    const separator: string = content.endsWith('\n') ? '' : '\n';
    return {
      binary: false,
      content: `${content}${separator}[stderr]\n${stderr}`,
    };
  }
}
