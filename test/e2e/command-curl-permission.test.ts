import * as fs from "node:fs/promises";
import * as path from "node:path";
import { describe, expect } from "vitest";
import { loadPlugin, outside, toolNamed } from "./command-security-support-env.js";
import { register, type SuiteCase } from "./command-security-support.js";
import { makeToolContext } from "../helpers.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import { textServer } from "./command-security-support-http.js";

const CASES: readonly SuiteCase[] = [
  [("propagates a webfetch denial through plugin execute"), async (): Promise<void> => {
    const loaded = await loadPlugin((("fs-curl-deny-")));
    loaded.harness.context.permission.assert = async (): Promise<never> => {
      await Promise.resolve();
      throw new Error((("permission denied by test")));
    };
    await expect((toolNamed((loaded.tools), (("curl"))).execute(({ url: ("https://example.com/") }), (makeToolContext())))).rejects.toThrow((("permission denied by test")));
  }],
  [("gates external curl output on the containing directory"), async (): Promise<void> => {
    const loaded = await loadPlugin((("fs-curl-out-boundary-")));
    const fixture = await textServer((("body")));
    const realOutside: string = await fs.realpath(((await outside()).dir));
    const requests: PermissionAssertInput[] = [];
    loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
      await Promise.resolve();
      requests.push((request));
    };

    await toolNamed((loaded.tools), (("curl"))).execute(
      ({
        output: path.join((realOutside), (("out.txt"))),
        url: (`${fixture.url}/body`),
      }),
      (makeToolContext()),
    );

    const external: PermissionAssertInput | undefined = requests.find(((request: PermissionAssertInput): boolean => request.action === ("external_directory")));
    expect((external?.resources)).toEqual(([(`${realOutside}/*`)]));
    expect((await fs.readFile((path.join((realOutside), (("out.txt")))), (("utf8"))))).toBe((("body")));
  }],
  [("propagates an external output denial through plugin execute"), async (): Promise<void> => {
    const outsideValue = await outside();
    const loaded = await loadPlugin((("fs-curl-out-deny-")));
    const fixture = await textServer((("body")));
    loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
      await Promise.resolve();
      if (request.action === ("external_directory")) {throw new Error((("external denied by test")));}
    };
    await expect(
      (toolNamed((loaded.tools), (("curl"))).execute(
        ({
          output: path.join((outsideValue.dir), (("out.txt"))),
          url: (`${fixture.url}/body`),
        }),
        (makeToolContext()),
      )),
    ).rejects.toThrow((("external denied by test")));
  }],
];

describe((("curl permission propagation")), ((): void => {
  register((CASES));
}));
