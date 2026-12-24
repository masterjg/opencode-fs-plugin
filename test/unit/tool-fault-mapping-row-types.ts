import type {
  AnySpec,
  CaseContext,
  CaseExpectation,
} from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Fault } from './fault-proxy.js';
import { NO_VALUE } from '../../src/core/absent.js';

export type StatfsValue = Record<'type' | 'bsize' | 'blocks' | 'bfree' | 'bavail' | 'files' | 'ffree', number>;

export type Prepare = (context: DeepReadonly<CaseContext>) => void | Promise<void>;

export type Row = readonly [
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: CaseExpectation | string,
  prepare?: Prepare,
];

type ScenarioBody = (context: DeepReadonly<CaseContext>) => Promise<void>;
type NamedScenario = readonly [name: string, body: ScenarioBody];

export type Scenario = NamedScenario;

/** Builds one tool case row. */
export const row = function row(...args: DeepReadonly<[...Row]>): Row {
  return args;
};

/** Builds one named scenario row. */
export const scenarioOf = function scenarioOf(name: string, body: ScenarioBody): Scenario {
  return [name, body];
};

/** Builds one named group of scenario rows. */
export const scenarioGroup = (
  title: string,
  ...scenarios: readonly Scenario[]
): readonly [string, readonly Scenario[]] => [title, scenarios];

/** Builds a scenario list. */
export const scenarioList = (...scenarios: readonly Scenario[]): readonly Scenario[] => scenarios;

/** Builds one named group of tool case rows. */
export const rowGroup = function rowGroup(
  title: string,
  ...rows: DeepReadonly<readonly Row[]>
): readonly [string, readonly Row[]] {
  const entries: readonly Row[] = [...rows];
  return [title, entries];
};

/** Builds a rejection fault for one operation and optional path. */
export const faultFor = function faultFor(
  op: string,
  pathName?: string,
  code: string = 'EACCES',
  skip?: number,
): Fault {
  return {
    ...skip === NO_VALUE ? {} : { skip },
    code,
    op,
    ...pathName === NO_VALUE ? {} : { path: pathName },
  };
};

/** Builds a value-returning fault for one operation and optional path. */
export const valueFault = function valueFault(
  op: string,
  pathName: string | undefined,
  value: unknown,
  skip?: number,
): Fault {
  return {
    ...pathName === NO_VALUE ? {} : { path: pathName },
    ...skip === NO_VALUE ? {} : { skip },
    ...{ op, value },
  };
};
