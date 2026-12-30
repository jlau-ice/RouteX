import Workspace from "./workspace";
import Admin from "./admin";
import { adminSettings } from "@/lib/admin";
import { notFound } from "next/navigation";
import baseRules from "@/lib/base-rules.json";
import { getStorageMode } from "@/lib/storage";

export default function WorkspacePage({ admin = false }: { admin?: boolean }) {
  const counts: Record<string, number> = {};
  for (const rule of baseRules) {
    const parts = rule.split(",");
    const target = parts.at(-1) === "no-resolve" ? parts.at(-2) : parts.at(-1);
    if (
      target &&
      !["DIRECT", "REJECT", "REJECT-DROP", "PASS", "GLOBAL"].includes(target)
    )
      counts[target] = (counts[target] ?? 0) + 1;
  }
  const storageMode = getStorageMode();
  const props = {
    baseCounts: counts,
    baseCount: baseRules.length,
    storageMode,
  };
  const enabled = !!adminSettings();
  if (!admin) return <Workspace {...props} adminEnabled={enabled} />;
  if (!enabled) notFound();
  return <Admin {...props} />;
}
