import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

test("PostgreSQL storage persists configurations and enforces edit credentials without Supabase", async (t) => {
  const root = path.resolve(import.meta.dirname, "..");
  const folder = await fs.mkdtemp(path.join(root, "node_modules", ".routex-pg-tests-"));
  const db = new PGlite();
  const oldUrl = process.env.DATABASE_URL;
  const require = createRequire(import.meta.url);
  try {
    const schema = await fs.readFile(path.join(root, "postgres/schema.sql"), "utf8");
    await db.exec(schema);
    await db.exec(schema);
    for (const file of await fs.readdir(path.join(root, "lib"))) {
      if (!file.endsWith(".ts")) continue;
      const source = await fs.readFile(path.join(root, "lib", file), "utf8");
      await fs.writeFile(path.join(folder, file.replace(/\.ts$/, ".js")), ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      }).outputText);
    }
    // Only the transport is substituted: production SQL runs against PostgreSQL.
    const pg = require("pg");
    t.mock.method(pg, "Pool", function () {
      return {
        on() {},
        async end() {},
        async query(sql, values) {
          const result = await db.query(sql, values);
          return { rows: result.rows, rowCount: result.affectedRows };
        },
      };
    });
    t.mock.method(globalThis, "fetch", async () => { throw new Error("Local mode contacted Supabase"); });
    process.env.DATABASE_URL = "postgresql://fixture.invalid/routex";
    const storage = require(path.join(folder, "storage.js"));
    assert.equal(storage.getStorageMode(), "postgres");
    assert.equal(await storage.loadBaseRules(), null);
    const config = {
      version: 1,
      subscriptions: [{ id: "first", label: "O'Reilly's nodes", url: "https://fixture.example/sub" }],
      groups: [], ruleMapping: [], customRules: [],
    };
    const editKey = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(editKey).digest("hex");
    const id = await storage.saveConfig(config, hash);
    assert(storage.isConfigId(id));
    assert.deepEqual(await storage.loadConfig(id), config);
    assert.deepEqual(await storage.loadEditableConfig(id, hash), config);
    assert.equal(await storage.loadEditableConfig(id, "0".repeat(64)), null);
    assert.equal(await storage.loadConfig("' or true --"), null);
    assert.equal(await storage.loadConfig(randomUUID()), null);
    const updated = { ...config, customRules: [{ type: "DOMAIN-SUFFIX", value: "example.org", group: "DIRECT" }] };
    assert.equal(await storage.updateConfig(id, "0".repeat(64), updated), false);
    assert.deepEqual(await storage.loadConfig(id), config);
    assert.equal(await storage.updateConfig(id, hash, updated), true);
    assert.deepEqual(await storage.loadEditableConfig(id, hash), updated);
    const { rows } = await db.query("select id, edit_secret_hash from public.routex_configs");
    assert.deepEqual(rows, [{ id, edit_secret_hash: hash }]);
    assert.notEqual(rows[0].edit_secret_hash, editKey);
    await assert.rejects(storage.saveConfig(config, "bad-hash"), /Invalid edit secret hash/);
    await assert.rejects(storage.saveConfig({ ...config, version: 9 }, hash));

    // Exercise the actual admin handlers against the same isolated PostgreSQL fixture.
    const route = await fs.readFile(path.join(root, "app/api/admin/route.ts"), "utf8");
    await fs.writeFile(path.join(folder, "admin-route.js"), ts.transpileModule(
      route.replaceAll("@/lib/", "./"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText);
    const api = require(path.join(folder, "admin-route.js"));
    const { NextRequest } = require("next/server");
    const password = randomBytes(24).toString("base64url");
    const { execFileSync } = await import("node:child_process");
    const digest = execFileSync(process.execPath, [path.join(root, "scripts/admin-password.mjs")],
      { input: password, encoding: "utf8" }).trim().split("=")[1];
    const origin = "https://fixture.example";
    const email = "test@fixture.example";
    const env = { ROUTEX_ADMIN_ORIGIN: origin, ROUTEX_ADMIN_EMAIL: email, ROUTEX_ADMIN_ID: id, ROUTEX_ADMIN_HASH: digest };
    for (const [key, value] of Object.entries(env)) {
      const old = process.env[key];
      process.env[key] = value;
      t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    }
    let cookie = "";
    const call = (method, body, source = origin) => api[method](new NextRequest(origin + "/api/admin", {
      method, headers: { "content-type": "application/json", origin: source, cookie },
      body: body && JSON.stringify(body),
    }));
    assert.equal((await call("GET")).status, 401);
    assert.equal((await call("PUT", { id, config })).status, 401);
    assert.equal((await call("POST", { email, password }, "https://other.example")).status, 403);
    assert.equal((await call("POST", { email, password: "wrong" })).status, 401);
    const login = await call("POST", { email, password });
    assert.equal(login.status, 200);
    const header = login.headers.get("set-cookie");
    for (const attr of ["HttpOnly", "Secure", "SameSite=strict"]) assert(header.toLowerCase().includes(attr.toLowerCase()));
    cookie = header.split(";")[0];
    const current = await (await call("GET")).json();
    assert.equal(current.id, id);
    assert.deepEqual(current.config, updated);
    assert(!current.editKey);
    const change = { ...current, config };
    assert.equal((await call("PUT", change, "https://other.example")).status, 403);
    assert.equal((await call("PUT", { ...change, id: randomUUID() })).status, 400);
    assert.equal((await call("PUT", change)).status, 200);
    assert.equal((await call("PUT", change)).status, 409);
    assert.deepEqual(await storage.loadEditableConfig(id, hash), config);
    assert.deepEqual(await storage.loadConfig(id), config);
    assert.equal((await call("DELETE")).status, 200);
    assert.equal((await call("GET")).status, 401);
    assert.equal((await call("PUT", change)).status, 401);

    // Missing or blank DATABASE_URL preserves the existing cloud backend.
    process.env.DATABASE_URL = " ";
    assert.equal(storage.getStorageMode(), "supabase");
    t.mock.method(globalThis, "fetch", async (url) => {
      assert(String(url).endsWith("/rpc/get_routex_base_rules"));
      return Response.json(["MATCH,DIRECT"]);
    });
    assert.deepEqual(await storage.loadBaseRules(), ["MATCH,DIRECT"]);
  } finally {
    if (oldUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldUrl;
    delete globalThis.routexPostgres;
    await db.close();
    await fs.rm(folder, { recursive: true, force: true });
  }
});
