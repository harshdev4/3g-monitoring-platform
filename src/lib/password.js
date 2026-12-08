import { randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(nodeScrypt);
const HASH_PREFIX = "scrypt";
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, KEY_LENGTH);
  return `${HASH_PREFIX}$${salt}$${Buffer.from(key).toString("hex")}`;
}

export async function verifyPassword(password, storedPassword) {
  if (!storedPassword?.startsWith(`${HASH_PREFIX}$`)) {
    return password === storedPassword;
  }

  const [, salt, storedKey] = storedPassword.split("$");
  if (!salt || !storedKey || !/^[a-f\d]+$/i.test(storedKey)) return false;

  const expected = Buffer.from(storedKey, "hex");
  const actual = Buffer.from(await scrypt(password, salt, expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
