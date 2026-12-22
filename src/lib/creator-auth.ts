import { Redis } from "@upstash/redis";
import {
  randomBytes,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";

const SESSION_TTL = 7 * 24 * 60 * 60;
const LOGIN_WINDOW = 15 * 60;
const MAX_LOGIN_ATTEMPTS = 5;

interface CreatorAccount {
  creatorId: string;
  passwordHash: string;
  createdAt: number;
}

interface CreatorSession {
  creatorId: string;
  expiresAt: number;
}

function getDatabase() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;

  if (!url || !token) {
    throw new Error("Creator account database unavailable.");
  }

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    throw new Error("Invalid creator account environment.");
  }

  return {
    redis: new Redis({ url, token }),
    prefix: `pta:creator-auth:v1:${namespace}`,
    cookieName: `__Host-pta-creator-${namespace}`,
  };
}

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

function validCreatorId(creatorId: string): boolean {
  return (
    typeof creatorId === "string" &&
    creatorId.trim().length > 0 &&
    creatorId.length <= 200
  );
}

function validPassword(password: string): boolean {
  return (
    typeof password === "string" &&
    password.length >= 12 &&
    password.length <= 128
  );
}

function validToken(token: string): boolean {
  return (
    typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token)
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

async function hashPassword(
  password: string
): Promise<string> {
  if (!validPassword(password)) {
    throw new Error(
      "Password must contain 12 to 128 characters."
    );
  }

  const salt = randomBytes(32).toString("hex");
  const hash = await derivePassword(password, salt);

  return `scrypt:${salt}:${hash.toString("hex")}`;
}

async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!validPassword(password)) {
    return false;
  }

  const [algorithm, salt, hash] = storedHash.split(":");

  if (
    algorithm !== "scrypt" ||
    !salt ||
    !hash ||
    !/^[a-f0-9]{64}$/.test(salt) ||
    !/^[a-f0-9]{128}$/.test(hash)
  ) {
    return false;
  }

  const derived = await derivePassword(password, salt);
  const expected = Buffer.from(hash, "hex");

  return timingSafeEqual(derived, expected);
}

async function creatorExists(
  redis: Redis,
  creatorId: string
): Promise<boolean> {
  const registry = await redis.get<string[]>(
    "pta:creators_registry"
  );

  if (Array.isArray(registry) && registry.length > 0) {
    if (!registry.includes(creatorId)) {
      return false;
    }

    const creator = await redis.get<{ id: string }>(
      `pta:creator:${creatorId}`
    );

    return creator?.id === creatorId;
  }

  const legacy = await redis.get<{ id: string }[]>(
    "pta:creators_list"
  );

  return (
    Array.isArray(legacy) &&
    legacy.some((creator) => creator.id === creatorId)
  );
}

export async function activateCreatorAccount(
  creatorId: string,
  token: string,
  password: string
) {
  if (
    !validCreatorId(creatorId) ||
    !validToken(token)
  ) {
    throw new Error("Invalid invitation.");
  }

  if (!validPassword(password)) {
    throw new Error(
      "Password must contain 12 to 128 characters."
    );
  }

  const { redis, prefix } = getDatabase();

  if (!(await creatorExists(redis, creatorId))) {
    throw new Error("Invalid invitation.");
  }

  const encodedId = encodeURIComponent(creatorId);
  const accountKey = `${prefix}:account:${encodedId}`;
  const invitationKey = `${prefix}:invitation:${encodedId}`;
  const tokenHash = hashToken(token);

  const invitation = await redis.get<{
    creatorId: string;
    tokenHash: string;
    expiresAt: number;
  }>(invitationKey);

  if (
    !invitation ||
    invitation.creatorId !== creatorId ||
    invitation.tokenHash !== tokenHash ||
    invitation.expiresAt <= Date.now()
  ) {
    throw new Error("Invalid or expired invitation.");
  }

  const account: CreatorAccount = {
    creatorId,
    passwordHash: await hashPassword(password),
    createdAt: Date.now(),
  };

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    if redis.call("EXISTS", KEYS[1]) == 1 then
      return 0
    end

    local raw = redis.call("GET", KEYS[2])

    if not raw then
      return 0
    end

    local invitation = cjson.decode(raw)

    if invitation.tokenHash ~= ARGV[1] then
      return 0
    end

    if invitation.creatorId ~= ARGV[2] then
      return 0
    end

    if invitation.expiresAt <= tonumber(ARGV[3]) then
      return 0
    end

    redis.call("SET", KEYS[1], ARGV[4])
    redis.call("DEL", KEYS[2])

    return 1
    `,
    [accountKey, invitationKey],
    [
      tokenHash,
      creatorId,
      Date.now(),
      JSON.stringify(account),
    ]
  );

  if (result !== 1) {
    throw new Error(
      "Invitation expired, revoked, or already used."
    );
  }

  return { success: true };
}

async function createCreatorSession(
  creatorId: string
) {
  const { redis, prefix, cookieName } = getDatabase();

  const token = randomBytes(32).toString("hex");

  const session: CreatorSession = {
    creatorId,
    expiresAt: Date.now() + SESSION_TTL * 1000,
  };

  const cookieStore = await cookies();
  const previousToken = cookieStore.get(cookieName)?.value;

  if (previousToken && validToken(previousToken)) {
    await redis.del(
      `${prefix}:session:${hashToken(previousToken)}`
    );
  }

  await redis.set(
    `${prefix}:session:${hashToken(token)}`,
    session,
    { ex: SESSION_TTL }
  );

  cookieStore.set(cookieName, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

export async function loginCreator(
  creatorId: string,
  password: string
) {
  if (
    !validCreatorId(creatorId) ||
    !validPassword(password)
  ) {
    return { success: false };
  }

  const { redis, prefix } = getDatabase();

  const encodedId = encodeURIComponent(creatorId);
  const accountKey = `${prefix}:account:${encodedId}`;
  const attemptsKey = `${prefix}:attempts:${encodedId}`;

  const attempts = await redis.eval<number[], number>(
    `
    local count = redis.call("INCR", KEYS[1])

    if count == 1 then
      redis.call("EXPIRE", KEYS[1], ARGV[1])
    end

    return count
    `,
    [attemptsKey],
    [LOGIN_WINDOW]
  );

  if (attempts > MAX_LOGIN_ATTEMPTS) {
    return {
      success: false,
      error: "Too many attempts. Try again in 15 minutes.",
    };
  }

  const account = await redis.get<CreatorAccount>(
    accountKey
  );

  if (!account || account.creatorId !== creatorId) {
    return { success: false };
  }

  if (
    !(await verifyPassword(password, account.passwordHash))
  ) {
    return { success: false };
  }

  if (!(await creatorExists(redis, creatorId))) {
    return { success: false };
  }

  await redis.del(attemptsKey);
  await createCreatorSession(creatorId);

  return { success: true };
}

export async function getCreatorSession(): Promise<
  CreatorSession | null
> {
  const { redis, prefix, cookieName } = getDatabase();

  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (!token || !validToken(token)) {
    return null;
  }

  const session = await redis.get<CreatorSession>(
    `${prefix}:session:${hashToken(token)}`
  );

  if (
    !session ||
    !validCreatorId(session.creatorId) ||
    session.expiresAt <= Date.now()
  ) {
    return null;
  }

  const account = await redis.get<CreatorAccount>(
    `${prefix}:account:${encodeURIComponent(session.creatorId)}`
  );

  if (
    !account ||
    account.creatorId !== session.creatorId ||
    !(await creatorExists(redis, session.creatorId))
  ) {
    return null;
  }

  return session;
}

export async function logoutCreator() {
  const { redis, prefix, cookieName } = getDatabase();

  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (token && validToken(token)) {
    await redis.del(
      `${prefix}:session:${hashToken(token)}`
    );
  }

  cookieStore.set(cookieName, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return { success: true };
}

function normalizeCreatorHandle(handle: string): string {
  return handle.trim().replace(/^@/, "").toLowerCase();
}

export async function loginCreatorByHandle(
  handle: string,
  password: string
) {
  if (
    typeof handle !== "string" ||
    handle.length > 100 ||
    !validPassword(password)
  ) {
    return { success: false };
  }

  const normalized = normalizeCreatorHandle(handle);

  if (!/^[a-z0-9._]{1,24}$/.test(normalized)) {
    return { success: false };
  }

  const { redis } = getDatabase();

  const registry = await redis.get<string[]>(
    "pta:creators_registry"
  );

  type LoginCreatorRecord = {
    id: string;
    handle: string;
  };

  let records: LoginCreatorRecord[] = [];

  if (Array.isArray(registry) && registry.length > 0) {
    const results = await Promise.all(
      registry.map((id) =>
        redis.get<LoginCreatorRecord>(
          `pta:creator:${id}`
        )
      )
    );

    records = results.filter(
      (record): record is LoginCreatorRecord =>
        record !== null
    );
  } else {
    const legacy = await redis.get<LoginCreatorRecord[]>(
      "pta:creators_list"
    );

    if (Array.isArray(legacy)) {
      records = legacy;
    }
  }

  const matches = records.filter(
    (creator) =>
      validCreatorId(creator.id) &&
      typeof creator.handle === "string" &&
      normalizeCreatorHandle(creator.handle) === normalized
  );

  if (matches.length !== 1) {
    return { success: false };
  }

  return loginCreator(matches[0].id, password);
}
