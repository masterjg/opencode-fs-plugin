import type { Buf } from '../support/readonly/buf.js';
import type { CodedError } from '../support/errors/coded-error.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import type { RenderedResult } from '../contracts/rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import type { ExitCode as ToolExitCode } from '../contracts/tool/exit-code.js';
import type { Result as ToolResult } from '../contracts/tool/result.js';

const BINARY_PROBE_LENGTH = 8192;
const NUL_BYTE_VALUE = 0;

/** Result renderer for UTF-8 output, stderr, and binary Base64 failures. */
export class BinaryAwareResultRenderer {
  private readonly binaryProbeLength: number = BINARY_PROBE_LENGTH;

  private readonly failureExitCode: ToolExitCode = ExitCodes.failure;

  private readonly successExitCode: ToolExitCode = ExitCodes.success;

  public render(result: Ro<ToolResult>): RenderedResult {
    const metadata: Record<string, unknown> = this.metadataFor(result);
    const stderr: string | undefined = result.stderr;
    if (typeof stderr !== 'undefined' && stderr.length > CollectionSizes.empty) {
      metadata.stderr = stderr;
    }
    if (result.stdout.length === CollectionSizes.empty) {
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
    for (let index: number = SequenceIndexes.first; index < length; index += SequenceIndexes.next) {
      if (buffer[index] === NUL_BYTE_VALUE) {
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
    if (typeof stderr === 'undefined' || stderr.length === CollectionSizes.empty) {
      return { binary: false, content };
    }
    const separator: string = content.endsWith('\n') ? '' : '\n';
    return {
      binary: false,
      content: `${content}${separator}[stderr]\n${stderr}`,
    };
  }
}
