import { buildFilter, resolveTargets } from './grep-targets.js';
import {
  type Ctx,
  type IO,
  type RunContext,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  type Input,
  inputSchema,
  type SearchOutput,
  type Target,
} from './grep-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { searchFiles, searchStdin } from './grep-match.js';
import { mk } from '../core/marker.js';
import { pathsFrom } from '../core/aliases.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
const patternError = (error: unknown): FsError => new FsError(`Invalid pattern: ${errorMessage(error)}`, 'invalid');
const escapePattern = (input: Ro<Input>): string => {
  if (input.fixed ?? false) {
    return input.pattern.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  }
  return input.pattern;
};
const wrapPattern = (pattern: string, input: Ro<Input>): string => {
  let wrapped: string = pattern;
  if (input.word ?? false) {
    wrapped = `\\b(?:${wrapped})\\b`;
  }
  if (input.line ?? false) {
    wrapped = `^(?:${wrapped})$`;
  }
  return wrapped;
};
const regexFlags = (input: Ro<Input>): string => {
  const ignoreCase: string = input.ignoreCase ?? false ? 'i' : '';
  const onlyMatching: string = input.onlyMatching ?? false ? 'g' : '';
  return `${ignoreCase}${onlyMatching}`;
};
const compileRegex = (pattern: string, flags: string): RegExp => {
  try {
    return new RegExp(pattern, flags);
  } catch (error: unknown) {
    throw mk(patternError(error), /m110/u);
  }
};
const buildRegex = (input: Ro<Input>): RegExp => compileRegex(
  wrapPattern(escapePattern(input), input),
  regexFlags(input),
);
type SearchRequest = { readonly ctx: RunContext; readonly input: Input }
  & { readonly io: IO };
const resolveSearchTargets = async (
  { ctx, input }: Ro<Pick<SearchRequest, 'ctx' | 'input'>>,
  paths: readonly string[],
): Promise<Target[]> => await resolveTargets({ ...{ ctx, input }, ...{ isIncluded: buildFilter(input) } }, paths);
const findOutput = async (
  ctx: Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>,
  input: Exclude<Extract<Ro<Input>, unknown>, never>,
  io: Ro<IO>,
  targets: Ro<readonly Target[]>,
): Promise<SearchOutput> => {
  const regex: RegExp = buildRegex(input);
  if (targets.length === ZERO) {
    return await searchStdin({ ...{ input, io }, ...{ regex } });
  }
  return await searchFiles(
    ctx,
    targets,
    regex,
    input,
  );
};
const renderSearch = (found: Ro<SearchOutput>, files: number): ToolResult => textResult(
  found.output.map((line: string): string => `${line}\n`).join(''),
  { files, matched: found.matchedAny },
  mk(found.matchedAny ? ZERO : ONE, /m11l/u),
);
const searchRequest = async (request: Extract<Ro<SearchRequest>, unknown>): ToolPromise => {
  const { ctx, input } = request;
  const { io } = request;
  const paths: string[] = pathsFrom(input) ?? [];
  const targets: Target[] = await resolveSearchTargets({ ctx, input }, paths);
  if (paths.length > ZERO && targets.length === ZERO) {
    return textResult(
      '',
      { files: ZERO, matched: false },
      ONE,
    );
  }
  const found: SearchOutput = await findOutput(
    ctx,
    input,
    io,
    targets,
  );
  return renderSearch(found, targets.length);
};
const GREP_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlNlYXJjaCBmaWxlIGNvbnRlbnRzIHdpdGggTGludXggYGdyZXBgIHNlbWFudGljcyAoYC1pYCwgYC12
  YCwgYC1uYCwgYC1IYCwgYC1oYCwgYC1sYCwgYC1MYCwgYC1jYCwgYC1vYCwgYC13YCwgYC14YCwgYC1GYCwgYC1yYCwgYC1BLy1C
  Ly1DYCwgYC0taW5jbHVkZWAsIGAtLWV4Y2x1ZGVgKS4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6ImdyZXAiLCJwaXBlYWJsZSI6
  ImZpbHRlciJ9
`;
export const grepTool: ToolSpec<Input> = toolSpec<Input>(GREP_META, [
  inputSchema,
  async (
    ctx: Ctx,
    input: Exclude<Extract<Exclude<Extract<Ro<Input>, unknown>, never>, unknown>, never>,
    io: Ro<IO>,
  ): ToolPromise => await searchRequest({ ...{ ctx, input }, ...{ io } }),
]);
