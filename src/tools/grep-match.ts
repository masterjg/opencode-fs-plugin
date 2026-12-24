import { collect, inputStream } from '../core/stream.js';
import type { Ctx, IO } from '../core/types.js';
import type {
  Input,
  SearchOutput,
  SearchResult,
  SearchSource,
  Target,
} from './grep-types.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { ONE } from '../core/numbers.js';
import type { Ro } from '../core/readonly.js';
import { searchBuffer } from './grep-buffer.js';
export const searchStdin = async (options: Ro<{
  input: Input;
  io: IO;
  regex: RegExp;
}>): Promise<SearchOutput> => {
  const data: Buffer = await collect(inputStream([], options.io.stdin));
  const result: SearchResult = searchBuffer('(standard input)', data, {
    ...{ input: options.input, regex: options.regex },
    ...{ showName: false },
  });
  return { matchedAny: result.matched, output: result.lines };
};
const readAndSearch = async (target: Ro<Target>, source: Ro<SearchSource>): Promise<SearchResult | undefined> => {
  let data: Buffer;
  try {
    data = await fs.readFile(target.full);
  } catch (error: unknown) {
    if (source.input.noMessages ?? false) {
      return NO_VALUE;
    }
    throw fromErrno(error);
  }
  return searchBuffer(
    target.requested,
    data,
    source,
  );
};
const nameShown = function nameShown(input: Ro<Input>, targetCount: number): boolean {
  if (input.noFilename ?? false) {
    return false;
  }
  return (input.withFilename ?? false) || targetCount > ONE || (input.recursive ?? false);
};
const mergeSearchResults = function mergeSearchResults(
  results: Ro<readonly (SearchResult | undefined)[]>,
): SearchOutput {
  const output: string[] = [];
  let matchedAny: boolean = false;
  for (const result of results) {
    if (typeof result === 'undefined') {
      continue;
    }
    output.push(...result.lines);
    matchedAny ||= result.matched;
  }
  return mk({ matchedAny, output }, /m1g2/u);
};
export const searchFiles = async function searchFiles(
  ctx: Extract<Ctx, unknown>,
  targets: Exclude<Extract<Exclude<Extract<Ro<Target[]>, unknown>, never>, unknown>, never>,
  regex: Ro<RegExp>,
  input: Ro<Input>,
): Promise<SearchOutput> {
  const source: SearchSource = { ...{ input, regex }, ...{ showName: nameShown(input, targets.length) } };
  const results: (SearchResult | undefined)[] = await mapLimit(
    targets,
    ctx.concurrency,
    async (target: Ro<Target>): Promise<SearchResult | undefined> => await readAndSearch(target, source),
    ctx.signal,
  );
  return mergeSearchResults(results);
};
