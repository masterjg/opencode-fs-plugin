import {
  HUNDRED,
  THOUSAND,
  THREE,
} from '../../src/core/numbers.js';
import { NUMBER_30, NUMBER_5000 } from '../numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

export interface Mutation {
  readonly append: boolean;
  readonly content: string;
  readonly delayMs: number;
}

export interface Row {
  readonly data?: {
    readonly body?: string;
    readonly expected?: readonly string[];
    readonly file?: string;
    readonly mutation?: Mutation;
    readonly seed?: string;
  };
  readonly kind: 'stream' | 'guard' | 'header';
  readonly name: string;
  readonly watch?: Readonly<Record<string, number>>;
}

interface StreamSpec {
  readonly append?: boolean;
  readonly content?: string;
  readonly expected: readonly string[];
  readonly file: string;
  readonly kind?: 'stream';
  readonly seed?: string;
  readonly watch?: Row['watch'];
}
interface GuardSpec { readonly kind: 'guard' }
interface HeaderSpec {
  readonly body: string;
  readonly file: string;
  readonly kind: 'header';
}
type RowSpec = GuardSpec | HeaderSpec | StreamSpec;

type StreamArgs = readonly [
  file: string,
  expected: readonly string[],
  change: readonly [boolean, string] | null,
  seed: string | null,
  watch?: Row['watch'],
];

const mutationOf = (append: boolean, content: string): Mutation => ({
  append,
  content,
  delayMs: HUNDRED,
});

const abortWatchOf = (
  abortAfterMs: number,
  intervalMs: number,
  timeoutMs: number,
): Row['watch'] => ({
  abortAfterMs,
  intervalMs,
  timeoutMs,
});

const TRUNC_WATCH: Row['watch'] = { belowLength: NUMBER_30, maxBytes: THREE };
const ABORT_WATCH: Row['watch'] = abortWatchOf(
  HUNDRED,
  THOUSAND,
  NUMBER_5000,
);

const streamExtras = (
  seed: string | null,
  watch: Row['watch'] | undefined,
): Pick<StreamSpec, 'seed' | 'watch'> => ({
  ...seed === null ? {} : { seed },
  ...watch === NO_VALUE ? {} : { watch },
});

const streamSpec = (...args: StreamArgs): StreamSpec => {
  const [
    file,
    expected,
    change,
    seed,
    watch,
  ] = args;
  const base: StreamSpec = {
    ...streamExtras(seed, watch),
    expected,
    file,
  };
  if (change === null) {
    return base;
  }
  const [append, content] = change;
  return {
    ...base,
    append,
    content,
  };
};

const guardSpec = (): RowSpec => ({ kind: 'guard' });

const headerSpec = (file: string, body: string): RowSpec => ({
  body,
  file,
  kind: 'header',
});

const streamRowOf = (spec: StreamSpec, name: string): Row => ({
  ...spec.watch === NO_VALUE ? {} : { watch: spec.watch },
  data: {
    ...spec.content === NO_VALUE ? {} : { mutation: mutationOf(spec.append ?? false, spec.content) },
    expected: spec.expected,
    file: spec.file,
    ...spec.seed === NO_VALUE ? {} : { seed: spec.seed },
  },
  kind: 'stream',
  name,
});

const rowOf = (spec: RowSpec, name: string): Row => {
  if (spec.kind === 'guard') {
    return { kind: 'guard', name };
  }
  if (spec.kind === 'header') {
    return {
      data: { body: spec.body, file: spec.file },
      kind: 'header',
      name,
    };
  }
  return streamRowOf(spec, name);
};

const ROW_NAMES: readonly string[] = `
returns initial content and appended data
starts when the followed file appears
rejects follow without exactly one file and aborts promptly
handles truncation and maxBytes
supports verbose headers and an already-aborted signal
stops a long interval when aborted
`.trim().split('\n');

const ROW_SPECS: readonly RowSpec[] = [
  streamSpec(
    'app.log',
    ['start', 'later'],
    [true, 'later\n'],
    'start\n',
  ),
  streamSpec(
    'late.log',
    ['created'],
    [false, 'created\n'],
    null,
  ),
  guardSpec(),
  streamSpec(
    'trunc.log',
    ['new'],
    [false, 'new\n'],
    '0123456789\n',
    TRUNC_WATCH,
  ),
  headerSpec('verbose.log', 'start\n'),
  streamSpec(
    'abort.log',
    ['start'],
    null,
    'start\n',
    ABORT_WATCH,
  ),
];

const rowSpecAt = (index: number): RowSpec => {
  const spec: RowSpec | undefined = ROW_SPECS[index];
  if (spec === NO_VALUE) {
    throw new RangeError(`missing row spec: ${index}`);
  }
  return spec;
};

export const ROWS: readonly Row[] = ROW_NAMES.map(
  (name: string, index: number): Row => rowOf(rowSpecAt(index), name),
);
