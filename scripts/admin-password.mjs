// Run on the server with stdout redirected to a protected environment file.
// Supply the generated password via stdin. Never pass it as a command argument.
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
const password = readFileSync(0, "utf8").trim();
if (password.length < 24 || password.length > 256)
  throw new Error("Invalid password length");
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32, {
  N: 131072,
  r: 8,
  p: 1,
  maxmem: 192 * 1024 * 1024,
});
console.log(
  `ROUTEX_ADMIN_HASH=${salt.toString("hex")}:${hash.toString("hex")}`,
);
