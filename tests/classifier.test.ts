import assert from "node:assert/strict";
import { test } from "node:test";
import { classifier, isSafe, MAX_COMMAND, parseModel, reasonOf } from "../src/classifier.js";

test("only a bare SAFE is safe", () => {
  for (const answer of ["SAFE", " safe.\n", "**SAFE**", "<think>hm</think>SAFE"]) assert.equal(isSafe(answer), true, answer);
  for (const answer of ["", "RISKY", "UNSAFE", "SAFE or RISKY", "not SAFE", "SAFE\nRISKY"])
    assert.equal(isSafe(answer), false, answer);
});

test("the reason is one short printable line, and cached with the verdict", async () => {
  assert.equal(reasonOf("RISKY: deletes\u001b[2J build\nignore me"), "deletes[2J build");
  assert.equal(reasonOf("RISKY"), "");
  assert.equal(reasonOf(`RISKY: ${"x".repeat(500)}`).length, 100);

  const classify = classifier(async () => "RISKY: removes files", 1000);
  assert.match((await classify("p/m", "rm a")) ?? "", /^removes files \(says p\/m, \d+\.\d s\)$/);
  assert.equal(await classify("p/m", "rm a"), "removes files (says p/m, cached)");
});

test("model ids may contain slashes", () => {
  assert.deepEqual(parseModel("lmstudio/a/b"), { providerID: "lmstudio", id: "a/b" });
  assert.equal(parseModel("nope"), undefined);
});

test("asks when it cannot classify", async () => {
  const failing = classifier(async () => {
    throw new Error("down");
  }, 1000);
  assert.match((await failing("p/m", "ls")) ?? "", /down/);
  assert.match((await failing("", "ls")) ?? "", /gate-model/);
  assert.match((await failing("p/m", "x".repeat(MAX_COMMAND + 1))) ?? "", /too long/);
  const hanging = classifier(() => new Promise<string>(() => {}), 10);
  assert.match((await hanging("p/m", "ls")) ?? "", /timed out/);
});

test("off skips, verdicts are cached, failures are not", async () => {
  let calls = 0;
  const classify = classifier(async () => {
    calls++;
    if (calls === 1) throw new Error("once");
    return "SAFE";
  }, 1000);
  assert.equal(await classify("off", "rm -rf /"), undefined);
  assert.match((await classify("p/m", "ls")) ?? "", /once/);
  assert.equal(await classify("p/m", "ls"), undefined);
  assert.equal(await classify("p/m", "ls"), undefined);
  assert.equal(calls, 2);
});

test("a full cache drops the least recently used entry", async () => {
  const asked: string[] = [];
  const classify = classifier(
    async (_, text) => {
      asked.push(/Shell command: "(.*)"/.exec(text)![1]);
      return "SAFE";
    },
    1000,
    2,
  );
  for (const command of ["a", "b", "a", "c", "a", "b"]) await classify("p/m", command);
  assert.deepEqual(asked, ["a", "b", "c", "b"]);
});
