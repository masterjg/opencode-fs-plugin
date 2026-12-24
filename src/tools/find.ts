import {
  applyAction,
  assertActionCombination,
  buildPatterns,
  printResults,
  renderResults,
  scanRoot,
} from './find-scan.js';
import type {
  Ctx,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  type Input,
  inputSchema,
  type Match,
  type MatchAction,
  type Scan,
} from './find-types.js';
import { eachSequential } from '../core/sequential.js';
import { pathsFrom } from '../core/aliases.js';
import type { Patterns } from './find-match.js';
import { resolveReferences } from './find-reference.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
const runFind = async function runFind(ctx: Ctx, input: Ro<Input>): ToolPromise {
  const action: MatchAction = input.action ?? 'print';
  assertActionCombination(input, action);
  const paths: string[] = pathsFrom(input) ?? ['.'];
  const patterns: Patterns = await resolveReferences({ ...{ ctx, input }, ...{ patterns: buildPatterns(input) } });
  const scan: Scan = { ...{ ctx, input }, ...{ patterns } };
  const found: Match[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    found.push(...await scanRoot(scan, requested));
  });
  if (action !== 'print') {
    return await applyAction({ ...{ action, found }, ...{ scan } });
  }
  return printResults(await renderResults(found, scan), input);
};
const FIND_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkZpbmQgZW50cmllcyB3aXRoIExpbnV4LWxpa2UgcHJlZGljYXRlczogYC1uYW1lYCwgYC1pbmFtZWAs
  IGAtcGF0aGAsIGAtbG5hbWVgLCBgLWlsbmFtZWAsIGAtcmVnZXhgLCBgLWlyZWdleGAsIGAtdHlwZWAsIGAtc2l6ZWAsIGAtbXRp
  bWVgLCBgLW1taW5gLCBgLW1heGRlcHRoYCwgYC1taW5kZXB0aGAsIGAtZW1wdHlgLCBgLXBlcm1gLCBgLXVpZGAsIGAtZ2lkYCwg
  YC11c2VyYCwgYC1ncm91cGAsIGAtbGlua3NgLCBgLWludW1gLCBgLXNhbWVmaWxlYCwgYC1mc3R5cGVgLCBgLW5ld2VyYCwgYC1u
  ZXdlclhZYCwgYC1wcmludGZgLCBgLUxgLCBgLXByaW50MGAuIGBhY3Rpb25gIGNhbiBwcmludCwgZGVsZXRlLCBvciB0cmFzaCBt
  YXRjaGVzOyB0aGUgc3RhcnRpbmcgZGlyZWN0b3J5IGl0c2VsZiBpcyBuZXZlciByZW1vdmVkLiIsIm11dGF0ZXMiOnRydWUsIm5h
  bWUiOiJmaW5kIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const findTool: ToolSpec<Input> = toolSpec<Input>(FIND_META, [inputSchema, runFind]);
