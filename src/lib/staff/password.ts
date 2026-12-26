
import {
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

export function validStaffPassword(
  password: unknown
): password is string {
  return (
    typeof password === "string" &&
    password.length >= 16 &&
    password.length <= 128
  );
}

async function derivePassword(
  password: string,
  salt: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      {
        N: 32768,
        r: 8,
        p: 3,
        maxmem: 64 * 1024 * 1024,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
        } else {
          resolve(derivedKey);
        }
      }
    );
  });
}

export async function hashStaffPassword(
  password: string
): Promise<string> {
  if (!validStaffPassword(password)) {
    throw new Error(
      "Staff passwords must contain 16 to 128 characters."
    );
  }

  const salt = randomBytes(32).toString("hex");
  const hash = await derivePassword(password, salt);

  return `scrypt:${salt}:${hash.toString("hex")}`;
}

export async function verifyStaffPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (
    !validStaffPassword(password) ||
    typeof storedHash !== "string"
  ) {
    return false;
  }

  const parts = storedHash.split(":");

  if (parts.length !== 3) {
    return false;
  }

  const [algorithm, salt, hash] = parts;

  if (
    algorithm !== "scrypt" ||
    !/^[a-f0-9]{64}$/.test(salt) ||
    !/^[a-f0-9]{128}$/.test(hash)
  ) {
    return false;
  }

  const derived = await derivePassword(password, salt);
  const expected = Buffer.from(hash, "hex");

  return timingSafeEqual(derived, expected);
}
