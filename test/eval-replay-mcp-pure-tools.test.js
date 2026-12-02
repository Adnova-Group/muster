import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const execFileP = promisify(execFile);
const rootDir = fileURLToPath(new URL("../", import.meta.url));

// The replay exits 1 when the 50% p95 target is missed. That target is a wall-clock benchmark:
// on a shared CI runner the in-process lane's margin (about 55-65% locally) can dip under it, so
// this test gates only what is deterministic (twelve calls, byte parity, the documented target)
// plus a direction check, and reads the report even from a run that missed the target.
async function replay(rounds) {
  try {
    const { stdout } = await execFileP(process.execPath, [
      join(rootDir, "eval", "perf", "replay-mcp-pure-tools.mjs"),
      `--rounds=${rounds}`,
    ], { cwd: rootDir, timeout: 60_000 });
    return JSON.parse(stdout);
  } catch (error) {
    if (error.code !== 1 || !error.stdout) throw error;
    return JSON.parse(error.stdout);
  }
}

test("the documented twelve-call MCP replay enforces byte parity and reports the p95 target", async () => {
  const report = await replay(3);
  assert.equal(report.callsPerReplay, 12);
  assert.equal(report.byteEquivalent, true);
  assert.equal(report.targetPct, 50);
  assert.equal(typeof report.targetMet, "boolean");
  assert.equal(report.targetMet, report.improvementPct >= 50);
  assert.ok(report.after.p95Ms < report.before.p95Ms,
    `in-process p95 ${report.after.p95Ms}ms is not below the CLI p95 ${report.before.p95Ms}ms`);
});
