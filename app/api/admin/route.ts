import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminSettings } from "@/lib/admin";
import { loadManagedConfig, updateManagedConfig } from "@/lib/postgres-storage";
import { validateAppConfig } from "@/lib/config-validation";
import { readConfigBody } from "@/lib/request-body";
import type { AppConfig } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cookie = "__Host-routex-admin";
const lifetime = 7 * 24 * 3600;
const options = {
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "strict",
} as const;
// One Node process. Restarting it invalidates all sessions.
const sessions = new Map<string, number>();
const attempts = new Map<string, { until: number; count: number }>();
let checking = 0;

function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function authorized(req: NextRequest) {
  const token = req.cookies.get(cookie)?.value;
  return token && (sessions.get(token) ?? 0) > Date.now();
}

function sameOrigin(req: NextRequest) {
  const expected = process.env.ROUTEX_ADMIN_ORIGIN;
  return !!expected && req.headers.get("origin") === expected;
}

function verify(password: string, digest: string) {
  const [salt, hash] = digest.split(":");
  return new Promise<boolean>((resolve, reject) => {
    scrypt(
      password,
      Buffer.from(salt, "hex"),
      32,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, key) =>
        err
          ? reject(err)
          : resolve(timingSafeEqual(key, Buffer.from(hash, "hex"))),
    );
  });
}

export async function POST(req: NextRequest) {
  const settings = adminSettings();
  if (!settings || !sameOrigin(req))
    return reply({ error: "请求来源无效" }, 403);
  const now = Date.now();
  const ip = req.headers.get("x-real-ip") || "local";
  for (const [key, value] of attempts)
    if (value.until <= now) attempts.delete(key);
  const attempt = attempts.get(ip) ?? { until: now + 600_000, count: 0 };
  if (attempt.count >= 8 || checking >= 2 || attempts.size >= 4096)
    return reply({ error: "登录尝试过多，请稍后再试" }, 429);
  attempt.count++;
  attempts.set(ip, attempt);
  const body = await readConfigBody(req).catch(() => null);
  if (
    !body ||
    typeof body.email !== "string" ||
    typeof body.password !== "string" ||
    body.password.length > 256 ||
    !body.password ||
    checking >= 2
  )
    return reply({ error: "请填写邮箱和密码" }, 400);
  checking++;
  try {
    const valid = await verify(body.password, settings.digest);
    if (!valid || body.email.trim().toLowerCase() !== settings.email)
      return reply({ error: "邮箱或密码错误" }, 401);
  } finally {
    checking--;
  }
  attempts.delete(ip);
  for (const [key, expires] of sessions)
    if (expires <= now) sessions.delete(key);
  const token = randomBytes(32).toString("base64url");
  sessions.set(token, now + lifetime * 1000);
  const response = reply({ ok: true });
  response.cookies.set(cookie, token, { ...options, maxAge: lifetime });
  return response;
}

export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return reply({ error: "请求来源无效" }, 403);
  sessions.delete(req.cookies.get(cookie)?.value ?? "");
  const response = reply({ ok: true });
  response.cookies.set(cookie, "", { ...options, maxAge: 0 });
  return response;
}

export async function GET(req: NextRequest) {
  const settings = adminSettings();
  if (!settings || !authorized(req)) return reply({ error: "请先登录" }, 401);
  try {
    const data = await loadManagedConfig(settings.id);
    return data ? reply(data) : reply({ error: "找不到绑定的配置" }, 404);
  } catch {
    return reply({ error: "暂时无法读取配置，请重试" }, 503);
  }
}

export async function PUT(req: NextRequest) {
  const settings = adminSettings();
  if (!settings || !authorized(req))
    return reply({ error: "登录已过期，请在新标签页登录后回来重试。" }, 401);
  if (!sameOrigin(req)) return reply({ error: "请求来源无效" }, 403);
  const body = await readConfigBody(req).catch(() => null);
  if (!body || body.id !== settings.id || typeof body.revision !== "string")
    return reply({ error: "配置或版本无效" }, 400);
  const issue = validateAppConfig(body.config);
  if (issue) return reply({ error: issue }, 400);
  try {
    const revision = await updateManagedConfig(
      settings.id,
      body.revision,
      body.config as AppConfig,
    );
    if (!revision)
      return reply(
        { error: "其他设备已更新配置。请先导出当前草稿，再刷新页面核对修改。" },
        409,
      );
    return reply({ revision });
  } catch {
    return reply({ error: "暂时无法保存配置，请重试" }, 503);
  }
}
