import type {
  Input,
  Match,
  Scan,
} from './find-types.js';
import { textResult, type ToolResult } from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { renderMatch } from './find-match.js';
import { ZERO } from '../core/numbers.js';

/**
 * Render every match through the printf formatter.
 *
 * @param found - Matched entries.
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Rendered and optionally sorted output lines.
 */
export const renderResults = async (found: DeepReadonly<Match[]>, scan: DeepReadonly<Scan>): Promise<string[]> => {
  const results: string[] = [];
  await eachSequential(found, async (match): Promise<void> => {
    results.push(
      await renderMatch({
        depth: match.depth,
        display: match.requested,
        full: match.full,
        input: scan.input,
        patterns: scan.patterns,
        root: match.root,
        stats: match.stats,
      }),
    );
  });
  if (scan.input.sort ?? true) {
    results.sort((left: string, right: string): number => left.localeCompare(right));
  }
  return results;
};

/**
 * Join rendered matches with the requested terminator.
 *
 * @param results - Rendered matches.
 * @param input - Parsed find input.
 * @returns The find result.
 */
export const printResults = (results: DeepReadonly<string[]>, input: DeepReadonly<Input>): ToolResult => {
  if (typeof input.printf !== 'undefined') {
    return textResult(results.join(''), { found: results.length });
  }
  const separator: '\n' | '\0' = input.print0 ?? false ? '\0' : '\n';
  return textResult(results.length === ZERO ? '' : results.join(separator) + separator, { found: results.length });
};
