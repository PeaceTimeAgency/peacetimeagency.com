import { isCreatorEligible, resolveCreatorLoginHandle } from "@/lib/creator-identity";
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
const PASSWORD_RESET_TTL = 30 * 60;
interface CreatorPasswordReset {
  creatorId: string;
  tokenHash: string;
  expiresAt: number;
}
export type CreatorAccessStatus = "active" | "suspended" | "removed";

interface CreatorAccount {
  accessStatus?: CreatorAccessStatus;
  creatorId: string;
  passwordHash: string;
  createdAt: number;
  sessionVersion?: number;
}

interface CreatorSession {
  creatorId: string;
  expiresAt: number;
  sessionVersion?: number;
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

  if (!(await isCreatorEligible(creatorId))) {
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
  sessionVersion: 0,
  accessStatus: "active",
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
  creatorId: string,
  sessionVersion: number
) {
  const { redis, prefix, cookieName } = getDatabase();

  const token = randomBytes(32).toString("hex");

  const session: CreatorSession = {
  creatorId,
  expiresAt: Date.now() + SESSION_TTL * 1000,
  sessionVersion,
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

  if (!account || account.creatorId !== creatorId || !hasActiveAccess(account)) {
    return { success: false };
  }

  if (
    !(await verifyPassword(password, account.passwordHash))
  ) {
    return { success: false };
  }

  if (!(await isCreatorEligible(creatorId))) {
    return { success: false };
  }

  await redis.del(attemptsKey);
await createCreatorSession(
  creatorId,
  account.sessionVersion ?? 0
);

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
  !hasActiveAccess(account) ||
  (account.sessionVersion ?? 0) !==
    (session.sessionVersion ?? 0) ||
  !(await isCreatorEligible(session.creatorId))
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

  const creatorId = await resolveCreatorLoginHandle(normalized);
  if (!creatorId) return { success: false };
  return loginCreator(creatorId, password);
}

export async function createCreatorPasswordReset(
  creatorId: string
) {
  if (
    !validCreatorId(creatorId) ||
    !(await isCreatorEligible(creatorId))
  ) {
    throw new Error("Invalid creator account.");
  }

  const { redis, prefix } = getDatabase();
  const encodedId = encodeURIComponent(creatorId);
  const accountKey = `${prefix}:account:${encodedId}`;
  const resetKey = `${prefix}:password-reset:${encodedId}`;

  const token = randomBytes(32).toString("hex");

  const reset: CreatorPasswordReset = {
    creatorId,
    tokenHash: hashToken(token),
    expiresAt: Date.now() + PASSWORD_RESET_TTL * 1000,
  };

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    local raw = redis.call("GET", KEYS[1])
    if not raw then return 0 end

    local account = cjson.decode(raw)
    if account.creatorId ~= ARGV[1] or
       (account.accessStatus ~= nil and account.accessStatus ~= "active") then return 0 end

    redis.call("SET", KEYS[2], ARGV[2], "EX", ARGV[3])
    return 1
    `,
    [accountKey, resetKey],
    [
      creatorId,
      JSON.stringify(reset),
      PASSWORD_RESET_TTL,
    ]
  );

  if (result !== 1) {
    throw new Error("Creator account unavailable.");
  }

  return {
    token,
    expiresAt: reset.expiresAt,
  };
}

export async function validateCreatorPasswordReset(
  creatorId: string,
  token: string
): Promise<boolean> {
  if (
    !validCreatorId(creatorId) ||
    !validToken(token)
  ) {
    return false;
  }

  const { redis, prefix } = getDatabase();
  const encodedId = encodeURIComponent(creatorId);

  const reset = await redis.get<CreatorPasswordReset>(
    `${prefix}:password-reset:${encodedId}`
  );

  if (
    !reset ||
    reset.creatorId !== creatorId ||
    reset.tokenHash !== hashToken(token) ||
    reset.expiresAt <= Date.now()
  ) {
    return false;
  }

  const account = await redis.get<CreatorAccount>(
    `${prefix}:account:${encodedId}`
  );

  return (
    !!account &&
    account.creatorId === creatorId &&
    hasActiveAccess(account) &&
    (await isCreatorEligible(creatorId))
  );
}

export async function resetCreatorPassword(
  creatorId: string,
  token: string,
  password: string
) {
  if (!validPassword(password)) {
    throw new Error(
      "Password must contain 12 to 128 characters."
    );
  }

  if (
    !(await validateCreatorPasswordReset(
      creatorId,
      token
    ))
  ) {
    throw new Error("Invalid or expired recovery link.");
  }

  const { redis, prefix } = getDatabase();
  const encodedId = encodeURIComponent(creatorId);
  const accountKey = `${prefix}:account:${encodedId}`;
  const resetKey = `${prefix}:password-reset:${encodedId}`;
  const attemptsKey = `${prefix}:attempts:${encodedId}`;

  const passwordHash = await hashPassword(password);

  if (!(await isCreatorEligible(creatorId))) {
    throw new Error("Creator account unavailable.");
  }

  const result = await redis.eval<
    (string | number)[],
    number
  >(
    `
    local resetRaw = redis.call("GET", KEYS[2])
    local accountRaw = redis.call("GET", KEYS[1])

    if not resetRaw or not accountRaw then
      return 0
    end

    local reset = cjson.decode(resetRaw)
    local account = cjson.decode(accountRaw)

    if reset.creatorId ~= ARGV[1] or
       account.creatorId ~= ARGV[1] or
       (account.accessStatus ~= nil and account.accessStatus ~= "active") or
       reset.tokenHash ~= ARGV[2] or
       reset.expiresAt <= tonumber(ARGV[3]) then
      return 0
    end

    local version = account.sessionVersion or 0

    if type(version) ~= "number" or
       version < 0 or
       version % 1 ~= 0 or
       version >= 9007199254740991 then
      return 0
    end

    account.passwordHash = ARGV[4]
    account.sessionVersion = version + 1

    redis.call("SET", KEYS[1], cjson.encode(account))
    redis.call("DEL", KEYS[2], KEYS[3])

    return 1
    `,
    [accountKey, resetKey, attemptsKey],
    [
      creatorId,
      hashToken(token),
      Date.now(),
      passwordHash,
    ]
  );

  if (result !== 1) {
    throw new Error(
      "Recovery link expired, replaced, or already used."
    );
  }

  return { success: true };
}


function hasActiveAccess(account: CreatorAccount): boolean {
  return account.accessStatus === undefined || account.accessStatus === "active";
}

// Server-only engine. Call exclusively through an authorized admin action.
export async function setCreatorAccessStatus(
  creatorId: string,
  status: CreatorAccessStatus
) {
  if (!validCreatorId(creatorId) ||
      !["active", "suspended", "removed"].includes(status)) {
    throw new Error("Invalid access request.");
  }
  if (status === "active" && !(await isCreatorEligible(creatorId))) {
    throw new Error("Creator is not eligible for access.");
  }
  const { redis, prefix } = getDatabase();
  const id = encodeURIComponent(creatorId);
  const result = await redis.eval<(string | number)[], number>(
    `
    local raw = redis.call("GET", KEYS[1])
    if not raw then return 0 end
    local account = cjson.decode(raw)
    if account.creatorId ~= ARGV[1] then return 0 end
    local current = account.accessStatus or "active"
    if current ~= "active" and current ~= "suspended" and current ~= "removed" then return 0 end
    if current == "removed" and ARGV[2] == "suspended" then return 0 end
    local version = account.sessionVersion or 0
    if type(version) ~= "number" or version < 0 or
       version % 1 ~= 0 or version >= 9007199254740991 then return 0 end
    account.accessStatus = ARGV[2]
    account.sessionVersion = version + 1
    account.accessChangedAt = tonumber(ARGV[3])
    redis.call("SET", KEYS[1], cjson.encode(account))
    redis.call("DEL", KEYS[2], KEYS[3], KEYS[4])
    return 1
    `,
    [
      `${prefix}:account:${id}`,
      `${prefix}:password-reset:${id}`,
      `${prefix}:invitation:${id}`,
      `${prefix}:attempts:${id}`,
    ],
    [creatorId, status, Date.now()]
  );
  if (result !== 1) throw new Error("Unable to change creator access.");
  return { success: true as const };
}
