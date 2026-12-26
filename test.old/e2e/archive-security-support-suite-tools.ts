import {
  type Args,
  type Handler,
  stateOf,
  type SuiteFixture,
} from './archive-security-support-suite-model.js';
import {
  arrayOf as arr,
  recordOf as rec,
  stringOf as str,
} from '../values.js';
import { denied, external } from './archive-security-support-assert.js';
import {
  deniedRun,
  allUntouched as gateAllUntouched,
  interrupted as gateInterrupted,
  run as gateRun,
  untouched as gateUntouched,
  refuseWith,
} from './archive-security-support-gate.js';
import type { AnySpec } from '../cases.js';
import type { GatedRun } from '../gated.js';
import { resolveValue as rv } from './archive-security-support-suite-resolve.js';
import { TOOLS } from '../../src/tool-registry.js';

type Call = readonly [AnySpec, unknown];
type Pair = readonly [AnySpec, Readonly<Record<string, unknown>>];

const TOOL_NAMES: readonly string[] = 'ar cpio dd diff grep gunzip gzip pipe split tar tee unzip zip'.split(' ');
const SPECS: ReadonlyMap<string, AnySpec> = new Map(
  TOOLS
    .filter((spec): boolean => TOOL_NAMES.includes(spec.name))
    .map((spec): [string, AnySpec] => [spec.name, spec]),
);

const specFor = function specFor(value: unknown): AnySpec {
  const name: string = str(value, 'tool');
  const spec: AnySpec | undefined = SPECS.get(name);
  if (typeof spec === 'undefined') {
    throw new TypeError(`unknown archive tool: ${name}`);
  }
  return spec;
};

/** Builds a tool call tuple from a declarative tool name and input. */
export const callFor = function callFor(fx: SuiteFixture, [nm, inp]: Args): Call {
  return [specFor(nm), rv(fx, inp ?? {})];
};

export const run: Handler = async (fx, [nm, inp]) => {
  stateOf(fx).result = await gateRun(fx.sb, callFor(fx, [nm, inp]));
};
export const refuse: Handler = async (fx, [nm, payload]) => {
  const [input, code] = arr(payload);
  stateOf(fx).result = await refuseWith({
    call: callFor(fx, [nm, input]),
    code: str(code),
    sb: fx.sb,
  });
};
export const untouched: Handler = async (fx, args) => {
  const call: Call = callFor(fx, args);
  stateOf(fx).result = await gateUntouched(fx, call);
};
export const deny: Handler = async (fx, [nm, payload]) => {
  const [input, mode]: readonly unknown[] = arr(payload);
  const result: GatedRun = await deniedRun(fx.sb, callFor(fx, [nm, input]));
  if (str(mode) === 'external') {
    external(result, fx.outside);
  } else {
    denied(result);
  }
  stateOf(fx).result = result;
};
export const abort: Handler = fx => {
  const controller: AbortController = new AbortController();
  controller.abort();
  stateOf(fx).controller = controller;
};
export const interrupted: Handler = async (fx, [nm, inp]) => {
  const controller: AbortController | undefined = stateOf(fx).controller;
  if (typeof controller === 'undefined') {
    throw new TypeError('interrupted step requires abort');
  }
  const call: Call = callFor(fx, [nm, inp]);
  const request = {
    call,
    sb: fx.sb,
    signal: controller.signal,
  };
  await gateInterrupted(request);
};
const toPair = (fx: SuiteFixture, entry: unknown): Pair => {
  const [name, input] = arr(entry, 'call');
  return [specFor(name), rec(rv(fx, input ?? {}), 'input')];
};
export const allUntouched: Handler = async (fx, [calls]) => {
  const entries: readonly unknown[] = arr(calls, 'calls');
  const pairs = entries.map((entry: unknown): Pair => toPair(fx, entry));
  await gateAllUntouched(fx, pairs);
};
