import type {
  Input,
  Match,
  Scan,
} from './find-types.js';
import { textResult, type ToolResult } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { renderMatch } from './find-match.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';

export const renderResults = async (found: Ro<Match[]>, scan: Ro<Scan>): Promise<string[]> => {
  const results: string[] = [];
  await eachSequential(found, async (match): Promise<void> => {
    results.push(
      await renderMatch({
        ...{ depth: match.depth, display: match.requested },
        ...{ full: match.full, input: scan.input },
        ...{ patterns: scan.patterns, root: match.root },
        ...{ stats: match.stats },
      }),
    );
  });
  if (scan.input.sort ?? true) {
    results.sort((left: string, right: string): number => left.localeCompare(right));
  }
  return results;
};
export const printResults = (results: Ro<string[]>, input: Ro<Input>): ToolResult => {
  if (typeof input.printf !== 'undefined') {
    return textResult(results.join(''), { found: results.length });
  }
  const separator: '\n' | '\0' = input.print0 ?? false ? '\0' : '\n';
  return textResult(results.length === ZERO ? '' : results.join(separator) + separator, { found: results.length });
};
