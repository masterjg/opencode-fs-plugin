import {
  arHeader,
  newcEntry,
} from './archive-security-support-encode.js';
import {
  arrayOf,
  numberOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  GNU_HEX_CPIO,
  LEGACY_EMPTY_CPIO,
  LEGACY_OCTAL_CPIO,
} from './archive-security-support-model.js';
import { mv } from '../magic-numbers.js';

type Decode = (spec: unknown) => Buffer;
type Builder = (value: unknown, decode: Decode) => Buffer;

const fixtureBytes = (name: string): Buffer => {
  switch (name) {
    case 'gnu':
      return GNU_HEX_CPIO;
    case 'legacy':
      return LEGACY_OCTAL_CPIO;
    case 'legacyEmpty':
      return LEGACY_EMPTY_CPIO;
    default:
      throw new TypeError(`unknown fixture bytes: ${name}`);
  }
};

const textArg = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  return String(numberOf(value, 'text'));
};

const patchBytes: Builder = (value, decode) => {
  const parts: readonly unknown[] = arrayOf(value, 'patched');
  const copy: Buffer = Buffer.from(decode(parts[mv('magic0')]));
  copy.write(
    stringOf(parts[mv('magic2')], 'text'),
    numberOf(parts[mv('magic1')], 'offset'),
    'ascii',
  );
  return copy;
};

const bytePatch: Builder = (value, decode) => {
  const parts = arrayOf(value, 'byte');
  const copy: Buffer = Buffer.from(decode(parts[mv('magic0')]));
  copy[numberOf(parts[mv('magic1')], 'offset')] = numberOf(parts[mv('magic2')], 'byte');
  return copy;
};

const newcBytes: Builder = value => newcEntry({
  data: Buffer.from(stringOf(arrayOf(value, 'newc')[mv('magic1')], 'data')),
  name: stringOf(arrayOf(value, 'newc')[mv('magic0')], 'name'),
}).subarray(mv('magic0'), -mv('magic1'));

const repeatBytes: Builder = value => {
  const [entry, count] = arrayOf(value, 'repeat');
  return Buffer.alloc(numberOf(count, 'count'), numberOf(entry, 'byte'));
};

const concatBytes: Builder = (value, decode) => Buffer.concat(
  arrayOf(value, 'concat').map((part: unknown): Buffer => decode(part)),
);

const arBytes: Builder = value => {
  const parts: readonly unknown[] = arrayOf(value, 'ar');
  const [
    name,
    size,
    mode,
  ] = parts;
  const headerText: string = typeof mode === 'undefined'
    ? arHeader(textArg(name), textArg(size))
    : arHeader(
      textArg(name),
      textArg(size),
      { mode: stringOf(mode, 'mode') },
    );
  return Buffer.from(`!<arch>\nm${headerText}`, 'ascii');
};

const builderEntry = (kind: string, builder: Builder): [string, Builder] => [kind, builder];

const BYTE_BUILDERS: ReadonlyMap<string, Builder> = new Map<string, Builder>([
  ['$ar', arBytes],
  builderEntry('$byte', bytePatch),
  [...builderEntry('$concat', concatBytes)],
  builderEntry('$fixture', (value: unknown): Buffer => fixtureBytes(stringOf(value, 'fixture'))),
  ['$newc', newcBytes],
  builderEntry('$patched', patchBytes),
  ['$repeat', repeatBytes],
]);

/** Resolves arg declarative byte expression into arg buffer. */
export const resolveBytes = function resolveBytes(spec: unknown): Buffer {
  if (typeof spec === 'string') {
    return Buffer.from(spec, 'utf8');
  }
  const record: Readonly<Record<string, unknown>> = recordOf(spec, 'bytes');
  const entries: readonly (readonly [string, unknown])[] = Object.entries(record);
  const [first] = entries;
  if (entries.length === mv('magic0')) {
    throw new TypeError('empty byte expression');
  }
  const kind: string = first?.[mv('magic0')] ?? '';
  const value: unknown = first?.[mv('magic1')];
  const builder: Builder | undefined = BYTE_BUILDERS.get(kind);
  if (typeof builder === 'undefined') {
    throw new TypeError(`unknown byte expression: ${kind}`);
  }
  return builder(value, resolveBytes);
};
