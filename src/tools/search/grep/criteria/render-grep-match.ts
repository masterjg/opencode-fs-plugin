import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { ExitCode as ToolExitCode } from '@/core/contracts/tool/exit-code.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Renders aggregated grep lines into a newline-terminated tool result. */
export class RenderGrepMatch {
  private readonly one: ToolExitCode = Digits.one;

  private readonly results: BufferResultFactory;

  private readonly zero: ToolExitCode = Digits.zero;

  /** Creates a renderer backed by the supplied result factory. */
  public constructor(results: BufferResultFactory) {
    this.results = results;
  }

  /** Renders the empty result used when paths resolve to no targets. */
  public empty(): ToolResult {
    return this.results.text(
      '',
      { files: this.zero, matched: false },
      this.one,
    );
  }

  /** Renders matched output lines and match metadata. */
  public render(lines: readonly string[], files: number, matched: boolean): ToolResult {
    const text: string = lines.map((line: string): string => `${line}\n`).join('');
    return this.results.text(
      text,
      { files, matched },
      matched ? this.zero : this.one,
    );
  }
}
