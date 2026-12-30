"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { AppConfig, StorageMode } from "@/lib/types";
import Workspace from "./workspace";
import { Icon } from "./ui";

type Managed = { id: string; revision: string; config: AppConfig };

async function load(): Promise<Managed | null> {
  const response = await fetch("/api/admin", { cache: "no-store" });
  if (response.status === 401) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export default function Admin(props: {
  baseCounts: Record<string, number>;
  baseCount: number;
  storageMode: StorageMode;
}) {
  const [data, setData] = useState<Managed | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    load()
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) setError("无法加载配置，请刷新重试");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      active = false;
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const result = await load();
      if (!result) throw new Error("请确认浏览器允许本站使用 Cookie。");
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  if (data) return <Workspace {...props} managed={data} />;
  return (
    <div className="admin-entry">
      <form className="panel" method="post" onSubmit={login}>
        <Link className="brand" href="/">
          <span className="brand-mark">
            <Icon name="route" />
          </span>
          Route<span className="brand-x">X</span>
        </Link>
        <h1>管理员登录</h1>
        <p>登录后直接编辑已发布的配置，订阅地址保持不变。</p>
        <label>
          邮箱
          <input type="email" name="email" autoComplete="username" required />
        </label>
        <label>
          密码
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <span className="danger-text" role="alert">
            {error}
          </span>
        )}
        <button className="button primary" disabled={busy}>
          {busy ? "正在加载…" : "登录"}
        </button>
      </form>
    </div>
  );
}
