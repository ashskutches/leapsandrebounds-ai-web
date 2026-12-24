import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crc32, zip } from "./zip.ts";

const enc = (s: string) => new TextEncoder().encode(s);

test("the standard checksum", () => assert.equal(crc32(enc("123456789")), 0xcbf43926));

test("another program can open it", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zip-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, "a.zip");
  fs.writeFileSync(file, zip([{ name: "one.txt", bytes: enc("first") }, { name: "café.txt", bytes: enc("second") }]));
  let listed: string;
  try { listed = execFileSync("python3", ["-c", "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print([(n, z.read(n).decode()) for n in z.namelist()])", file], { encoding: "utf8" }); }
  catch (err) { if ((err as { code?: string }).code === "ENOENT") { t.skip("python3 is not here to check it"); return; } throw err; }
  assert.equal(listed.trim(), "[('one.txt', 'first'), ('café.txt', 'second')]");
});
