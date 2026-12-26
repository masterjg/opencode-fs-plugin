import type { Buf } from '../support/readonly/buf.js';
import type { ResultFactory } from './result-factory.js';
import type { Ro } from '../support/readonly/ro.js';
import type { ToolExitCode } from '../contracts/tool-exit-code.js';
import type { ToolResult } from '../contracts/tool-result.js';

/** In-memory Buffer factory for binary, JSON, and text tool results. */
export class BufferResultFactory implements ResultFactory {
  private readonly fallbackMetadata: Ro<Record<string, unknown>> = {};

  public binary(data: Buf, metadata?: Ro<Record<string, unknown>>, exitCode?: ToolExitCode): ToolResult {
    const copy: Buffer = Buffer.from(data);
    return this.create(
      copy,
      metadata,
      exitCode,
    );
  }

  public json(value: unknown, metadata?: Ro<Record<string, unknown>>, exitCode?: ToolExitCode): ToolResult {
    const serialized: string = JSON.stringify(value ?? null);
    return this.create(
      Buffer.from(serialized),
      metadata,
      exitCode,
    );
  }

  public text(text: string, metadata?: Ro<Record<string, unknown>>, exitCode?: ToolExitCode): ToolResult {
    const encoded: Buffer = Buffer.from(text, 'utf8');
    return this.create(
      encoded,
      metadata,
      exitCode,
    );
  }

  private create(
    stdout: Buf,
    metadata: Ro<Record<string, unknown>> | undefined,
    exitCode: ToolExitCode | undefined,
  ): ToolResult {
    const result: ToolResult = {
      metadata: { ...metadata ?? this.fallbackMetadata },
      stdout,
    };
    if (typeof exitCode === 'undefined') {
      return result;
    }
    return { ...result, exitCode };
  }
}
