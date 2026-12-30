import type { Buf } from '@/core/readonly/buf.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { ExitCode as ToolExitCode } from '@/core/contracts/tool/exit-code.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * In-memory Buffer factory for binary, JSON, and text tool results.
 */
export class BufferResultFactory {
  private readonly fallbackMetadata: Ro<Record<string, unknown>> = {};

  /**
   * Handles the binary operation.
   *
   * @param data The data input.
   * @param metadata The metadata input.
   * @param exitCode The exit code input.
   * @returns The resulting value.
   */
  public binary(data: Buf, metadata?: Ro<Record<string, unknown>>, exitCode?: ToolExitCode): ToolResult {
    const copy: Buffer = Buffer.from(data);
    return this.create(
      copy,
      metadata,
      exitCode,
    );
  }

  /**
   * Handles the json operation.
   *
   * @param value The value input.
   * @param metadata The metadata input.
   * @param exitCode The exit code input.
   * @returns The resulting value.
   */
  public json(value: unknown, metadata?: Ro<Record<string, unknown>>, exitCode?: ToolExitCode): ToolResult {
    const serialized: string = JSON.stringify(value ?? null);
    return this.create(
      Buffer.from(serialized),
      metadata,
      exitCode,
    );
  }

  /**
   * Handles the text operation.
   *
   * @param text The text input.
   * @param metadata The metadata input.
   * @param exitCode The exit code input.
   * @returns The resulting value.
   */
  public text(text: string, metadata?: Ro<Record<string, unknown>>, exitCode?: ToolExitCode): ToolResult {
    const encoded: Buffer = Buffer.from(text, 'utf8');
    return this.create(
      encoded,
      metadata,
      exitCode,
    );
  }

  /**
   * Creates the configured value.
   *
   * @param stdout The stdout input.
   * @param metadata The metadata input.
   * @param exitCode The exit code input.
   * @returns The resulting value.
   */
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
