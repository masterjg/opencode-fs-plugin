/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { PermissionGate } from "../../src/core/permissions.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { makeOutside, makeRoot } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

describe("PermissionGate", () : void => {
  it("asserts internal paths relative to the project", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_cp",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    const target: ResolvedTarget = await sb.resolveForCreate("dir/file");
    await gate.assert([{ target, boundary: target.full }]);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      action: "fs_cp",
      resources: ["dir/file"],
      save: ["dir/file"],
    });
  });

  it("asserts external boundaries and repository save roots", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    await fs.mkdir(path.join(outside.dir, ".git"));
    const sb: Sandbox = await Sandbox.create(root);
    const requests: Array<Record<string, unknown>> = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_rm",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request as unknown as Record<string, unknown>);
      },
    );
    const target: ResolvedTarget = await sb.resolveExisting(outside.file);
    await gate.assert([{ target, boundary: outside.dir }]);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      action: "external_directory",
      resources: [`${outside.dir}/*`],
      save: [`${outside.dir}/*`],
    });
    expect(requests[1]).toMatchObject({
      action: "fs_rm",
      resources: [outside.file],
      save: [outside.file],
    });
  });

  it("deduplicates resources and boundaries", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_cp",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    const a: ResolvedTarget = await sb.resolveExisting(outside.file);
    const b: ResolvedTarget = await sb.resolveExisting(outside.file);
    await gate.assert([
      { target: a, boundary: outside.dir },
      { target: b, boundary: outside.dir },
    ]);
    expect(requests).toHaveLength(2);
    expect((requests[1] as { resources: string[] }).resources).toEqual([outside.file]);
    expect((requests[1] as { save: string[] }).save).toEqual([outside.file]);
  });

  it("asserts a wildcard action for an empty target list", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_pipe",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    await gate.assert([]);
    expect(requests[0]).toMatchObject({
      action: "fs_pipe",
      resources: ["*"],
      save: ["*"],
    });
  });

  it("asserts trusted tool paths without an external gate", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_mktemp",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    await gate.assertTrusted(["/tmp/opencode/*"]);
    expect(requests[0]).toMatchObject({
      action: "fs_mktemp",
      resources: ["/tmp/opencode/*"],
      save: ["/tmp/opencode/*"],
    });
    // An empty list is a deliberate wildcard, not a broadening of a list.
    await gate.assertTrusted([]);
    expect(requests[1]).toMatchObject({ resources: ["*"], save: ["*"] });
  });

  it("saves an exact trusted host instead of a wildcard", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_command_network",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    await gate.assertTrusted(["registry.npmjs.org"]);
    expect(requests[0]).toMatchObject({
      action: "fs_command_network",
      resources: ["registry.npmjs.org"],
      save: ["registry.npmjs.org"],
    });
  });

  it("keeps a caller-supplied wildcard resource as a wildcard save", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_uname",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    await gate.assertTrusted(["*"]);
    expect(requests[0]).toMatchObject({ resources: ["*"], save: ["*"] });
  });

  it("saves an exact path resource from assert", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const requests: unknown[] = [];
    const gate: PermissionGate = new PermissionGate(
      {
        sessionID: "s",
        agent: "a",
        messageID: "m",
        id: "i",
      },
      "fs_tar",
      (full: string) : string => sb.resource(full),
      async (request: PermissionAssertInput) : Promise<void> => {
        requests.push(request);
      },
    );
    const target: ResolvedTarget = await sb.resolveForCreate("archive.tar");
    await gate.assert([{
      target,
      boundary: target.full,
      resource: "archive.tar",
    }]);
    expect(requests[0]).toMatchObject({
      action: "fs_tar",
      resources: ["archive.tar"],
      save: ["archive.tar"],
    });
  });
});
