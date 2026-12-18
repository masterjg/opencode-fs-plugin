import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type CaseRow, commandSandbox, externalGranted, nodeStage, parsed, register, runNode, runPipe } from "./command-support-cli-runner.js";
import { delay, makeOutsideFile, writeFileAt } from "./command-support-cli-fixture.js";
import { magic0o444, magic1, magic1500 } from "../magic-numbers.js";
import { makeOutside, pathExists } from "../helpers.js";
import { expect } from "vitest";
import { runtimeRoots } from "../setup-runtime.js";

const ROWS: readonly CaseRow[] = [
  ["command", "does not grant an external path from the child's stderr", async (): Promise<void> => {
    const outside = await makeOutsideFile("out.txt", "old\n");
    const script = `require('fs').writeFileSync(${JSON.stringify(outside.file)}, "ok")`;
    const result = await runNode(await commandSandbox(), script);
    expect(parsed(result)).toMatchObject({ exitCode: magic1, externalPaths: [], sandboxBlocked: true });
    expect(externalGranted(result, outside.dir)).toBe(false);
    expect(await fs.readFile(outside.file, "utf8")).toBe("old\n");
  }],
  ["command", "reports a denied external write without a path grant", async (): Promise<void> => {
    const outside = await makeOutsideFile("readonly.txt", "ro\n");
    await fs.chmod(outside.file, magic0o444);
    const script = `require('fs').writeFileSync(${JSON.stringify(outside.file)}, "no")`;
    const result = await runNode(await commandSandbox(), script);
    expect(parsed(result)).toMatchObject({ exitCode: magic1, externalPaths: [], sandboxBlocked: true });
    expect(parsed(result).stderr).toMatch(/EACCES|EPERM|EROFS/u);
    expect(externalGranted(result, outside.dir)).toBe(false);
  }],
  ["command", "never grants paths printed by the child", async (): Promise<void> => {
    const outside = await makeOutside();
    runtimeRoots().push(outside.dir);
    const fake = path.join(outside.dir, "printed.txt");
    const quoted = JSON.stringify(fake);
    const script = `console.log(${quoted});console.error('EACCES: permission denied, open ' + ${JSON.stringify(quoted)});console.error('path: ' + ${JSON.stringify(quoted)});process.exit(1);`;
    const result = await runNode(await commandSandbox(), script);
    expect(externalGranted(result, fake)).toBe(false);
    expect(parsed(result).externalPaths).toEqual([]);
    expect(await fs.readFile(fake, "utf8").catch((): string => "missing")).toBe("missing");
  }],
  ["command", "reports a repeated denied path without inventing a grant", async (): Promise<void> => {
    const outside = await makeOutsideFile("readonly.txt", "ro\n");
    await fs.chmod(outside.file, magic0o444);
    const script = `const fs=require('fs');try{fs.writeFileSync(${JSON.stringify(outside.file)},"no")}catch(e){console.error(e.message);}process.exit(1);`;
    const result = await runNode(await commandSandbox(), script);
    expect(parsed(result)).toMatchObject({ exitCode: magic1, externalPaths: [], sandboxBlocked: true });
    expect(externalGranted(result, outside.dir)).toBe(false);
  }],
  ["command", "kills detached descendants", async ({ root, sb }): Promise<void> => {
    const out = path.join(root, "child.alive");
    const script = `const {spawn}=require('child_process'),fs=require('fs');const code='setTimeout(()=>require("fs").writeFileSync(${JSON.stringify(out)},"1"),1000)';spawn(process.execPath,["-e",code],{detached:true,stdio:"ignore"}).unref();process.exit(0);`;
    await runNode(sb, script);
    await delay(magic1500);
    expect(await pathExists(out)).toBe(false);
  }],
  ["command", "works as a pipe filter", async ({ root, sb }): Promise<void> => {
    await writeFileAt(path.join(root, "in.txt"), "xyz\n");
    const result = await runPipe(sb, { stages: [{ args: { paths: ["in.txt"] }, tool: "cat" }, nodeStage("process.stdin.pipe(process.stdout)"), { tool: "cat" }] });
    expect(result.result.stdout.toString()).toBe("xyz\n");
  }],
];

register(ROWS);
