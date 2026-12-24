import type { Ctx } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export interface Target {
  full: string;
  requested: string;
}
export type SearchConfig = { after: number; before: number }
  & { maxCount: number | undefined };
export type SearchRun = { readonly count: number; readonly lastPrinted: number }
  & { readonly lines: readonly string[]; readonly matched: boolean };
export interface SearchResult {
  lines: string[];
  matched: boolean;
}
export interface SearchOutput {
  matchedAny: boolean;
  output: string[];
}
export type RowContext = { readonly config: SearchConfig; readonly input: Ro<Input> }
  & { readonly name: string; readonly regex: RegExp }
  & { readonly rows: readonly string[]; readonly showName: boolean };
export type TargetSearch = { readonly ctx: Ctx; readonly input: Ro<Input> }
  & { readonly isIncluded: (file: string) => boolean };
export type SearchSource = { readonly input: Ro<Input>; readonly regex: RegExp }
  & { readonly showName: boolean };
export type Input = InputSchemaInput;
export const SUMMARY_FLAGS: readonly (keyof Input)[] = [
  'filesWithMatches',
  'filesWithoutMatch',
  'count',
];
type InputSchemaSpec = `
after:i?
before:i?
context:i?
count:b?
exclude:s[]?
extended:b?
filesWithMatches:b?
filesWithoutMatch:b?
fixed:b?
ignoreCase:b?
include:s[]?
invert:b?
limit:i?
line:b?
lineNumbers:b?
maxCount:i?
noFilename:b?
noMessages:b?
onlyMatching:b?
path:s?
paths:s[]?
pattern:s
recursive:b?
withFilename:b?
word:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["pattern"],\
"properties":{"after":{"description":"Lines after (\`-A\`).","minimum":0,"type":"integer"},\
"before":{"minimum":0,"description":"Lines before (\`-B\`).","type":"integer"},"context":{"minimum":0,\
"description":"Lines of context (\`-C\`).","type":"integer"},"count":{"description":"Print match counts \
(\`-c\`).","type":"boolean"},"exclude":{"description":"Skip matching globs (\`--exclude\`).",\
"type":"array","items":{"minLength":1,"type":"string"}},"extended":{"description":"Extended regular \
expressions (\`-E\`).","type":"boolean"},"filesWithMatches":{"description":"Only print matching filenames \
(\`-l\`).","type":"boolean"},"filesWithoutMatch":{"description":"Only print non-matching filenames \
(\`-L\`).","type":"boolean"},"fixed":{"description":"Treat the pattern as literal text (\`-F\`).",\
"type":"boolean"},"ignoreCase":{"description":"Case-insensitive search (\`-i\`).","type":"boolean"},\
"include":{"description":"Only search matching globs (\`--include\`).","type":"array",\
"items":{"minLength":1,"type":"string"}},"invert":{"description":"Select non-matching lines (\`-v\`).",\
"type":"boolean"},"limit":{"description":"Alias for \`maxCount\`.","minimum":1,"type":"integer"},\
"line":{"description":"Match whole lines (\`-x\`).","type":"boolean"},"lineNumbers":{"description":"Print \
line numbers (\`-n\`).","type":"boolean"},"maxCount":{"minimum":1,"description":"Maximum matches per file \
(\`-m\`).","type":"integer"},"noFilename":{"description":"Never print filenames (\`-h\`).",\
"type":"boolean"},"noMessages":{"description":"Suppress error messages (\`-s\`).","type":"boolean"},\
"onlyMatching":{"description":"Print only the matching parts (\`-o\`).","type":"boolean"},\
"path":{"description":"Alias for a single element of \`paths\`.","type":"string"},\
"paths":{"description":"Files or directories. Omit to read stdin.","type":"array","items":{"minLength":1,\
"type":"string"}},"pattern":{"description":"Search pattern.","type":"string"},\
"recursive":{"description":"Search directories recursively (\`-r\`).","type":"boolean"},\
"withFilename":{"description":"Prefix matches with filenames (\`-H\`).","type":"boolean"},\
"word":{"description":"Match whole words (\`-w\`).","type":"boolean"}}}
`);
