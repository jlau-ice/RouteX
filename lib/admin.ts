import { isConfigId } from "./config-validation";

export function adminSettings() {
  const email = process.env.ROUTEX_ADMIN_EMAIL?.trim().toLowerCase();
  const id = process.env.ROUTEX_ADMIN_ID;
  const digest = process.env.ROUTEX_ADMIN_HASH;
  if (
    !process.env.ROUTEX_ADMIN_ORIGIN ||
    !process.env.DATABASE_URL?.trim() ||
    !email ||
    !id ||
    !isConfigId(id) ||
    !digest ||
    !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(digest)
  )
    return null;
  return { email, id, digest };
}
