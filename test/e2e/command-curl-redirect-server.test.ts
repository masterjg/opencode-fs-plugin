import { crossLab, makeProbe, type Probe, sameLab } from "./command-security-support-http.js";
import { describe, expect } from "vitest";
import { magic0, magic302, magic303 } from "../magic-numbers.js";
import { namedKey24, namedKey25 } from "../named-keys.js";
import { register, type SuiteCase } from "./command-security-support.js";
import { curlTool } from "../../src/tools/curl.js";
import { runSpec } from "../helpers.js";

const CASES: readonly SuiteCase[] = [
  [("follows a bodyless cross-origin GET with safe headers"), async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await crossLab(magic302, { body: ("ok"), probe });
    const { result } = await runSpec(curlTool, { headers: { [namedKey24]: ("text/plain") }, url: (`${lab.source.url}/start`) }, lab.sb);
    expect(probe.value().headers?.accept).toBe(("text/plain"));
    expect(result.stdout.toString()).toBe(("ok"));
  }],
  [("rewrites a 303 POST to a safe bodyless GET across origins"), async (): Promise<void> => {
    const seen: Probe = makeProbe();
    const lab = await crossLab(magic303, { body: ("ok"), probe: seen });
    const run = await runSpec(curlTool, { body: ("payload"), method: ("POST"), url: (`${lab.source.url}/start`) }, lab.sb);
    expect(run.result.stdout.toString()).toBe(("ok"));
    expect(seen.value().method).toBe(("GET"));
    expect(seen.value().body).toHaveLength(magic0);
  }],
  [("rewrites a same-origin 302 POST after the policy"), async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await sameLab(magic302, probe);
    const run = await runSpec(curlTool, { body: ("payload"), method: ("POST"), url: (`${lab.fixture.url}/start`) }, lab.sb);
    expect(probe.value().method).toBe(("GET"));
    expect(probe.value().body).toHaveLength(magic0);
    expect(run.result.stdout.toString()).toBe(("ok"));
  }],
  [("keeps credentials on a same-origin redirect"), async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await sameLab(magic302, probe);
    const run = await runSpec(curlTool, { headers: { [namedKey25]: ("Bearer secret") }, url: (`${lab.fixture.url}/start`) }, lab.sb);
    expect(run.result.stdout.toString()).toBe(("ok"));
    expect(probe.value().headers?.authorization).toBe(("Bearer secret"));
  }],
];

describe(("curl redirect security"), (): void => {
  register(CASES);
});
