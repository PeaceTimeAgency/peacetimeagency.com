
"use server";

import { cookies, headers } from "next/headers";
import { redis } from "@/lib/redis";
import { Creator } from "@/lib/creators";
import {
  getCreatorsFromDb,
  saveCreatorsToDb,
  getSiteSettingsFromDb,
  saveSiteSettingsToDb,
  SiteSettings,
  getNewsFromDb,
  saveNewsToDb
} from "@/lib/creators-db";
import { Article } from "@/lib/news";
import {
  CreatorSchema,
  ArticleSchema,
  SiteSettingsSchema
} from "@/lib/validation";
import { z } from "zod";
import {
  timingSafeEqual,
  randomBytes,
  createHash,
  createHmac
} from "node:crypto";

// ADMIN AUTHENTICATION CONFIGURATION

const SESSION_DURATION = 60 * 60 * 24;
const RATE_LIMIT_WINDOW = 60 * 15;
const MAX_IP_ATTEMPTS = 10;
const MAX_GLOBAL_ATTEMPTS = 100;

function getAuthConfig() {
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  const password = process.env.ADMIN_PIN;

  if (
    namespace !== "development" &&
    namespace !== "production"
  ) {
    return null;
  }

  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN ||
    !password ||
    password.length < 20 ||
    password.length > 128
  ) {
    return null;
  }

  return {
    namespace,
    password,
    cookieName: `pta_admin_session_${namespace}`,
    keyPrefix: `pta:${namespace}:auth`
  };
}

function secureCompare(a: string, b: string) {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();

  return timingSafeEqual(hashA, hashB);
}

function sessionSignature(
  sessionId: string,
  password: string,
  namespace: string
) {
  return createHmac("sha256", password)
    .update(`pta:admin:${namespace}:${sessionId}`)
    .digest("hex");
}

function validSessionId(value: string) {
  return /^[a-f0-9]{64}$/.test(value);
}

async function incrementRateLimit(key: string) {
return await redis.eval<number[], number>(
    `
      local attempts = redis.call("INCR", KEYS[1])
      if attempts == 1 or redis.call("TTL", KEYS[1]) < 0 then
        redis.call("EXPIRE", KEYS[1], ARGV[1])
      end
      return attempts
    `,
    [key],
    [RATE_LIMIT_WINDOW]
  );
}

// ADMIN LOGIN

export async function loginWithPin(pin: string) {
  const config = getAuthConfig();

  if (!config) {
    return {
      error: "Authentication service unavailable."
    };
  }

  if (
    typeof pin !== "string" ||
    pin.length < 20 ||
    pin.length > 128
  ) {
    return { error: "Invalid password." };
  }

  const headerList = await headers();

  const ip =
    headerList
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim() || "unknown";

  const ipHash = createHash("sha256")
    .update(ip)
    .digest("hex");

  const ipRateKey =
    `${config.keyPrefix}:attempts:ip:${ipHash}`;

  const globalRateKey =
    `${config.keyPrefix}:attempts:global`;

  try {
    const globalAttempts =
      await incrementRateLimit(globalRateKey);

    if (globalAttempts > MAX_GLOBAL_ATTEMPTS) {
      return {
        error: "Too many attempts. Try again later."
      };
    }

    const ipAttempts =
      await incrementRateLimit(ipRateKey);

    if (ipAttempts > MAX_IP_ATTEMPTS) {
      return {
        error: "Too many attempts. Try again later."
      };
    }
  } catch {
    console.error("[AUTH] Rate limit check failed.");

    return {
      error: "Authentication service unavailable."
    };
  }

  if (!secureCompare(pin, config.password)) {
    console.warn("[AUTH] Invalid credentials.");

    return { error: "Invalid password." };
  }

  const sessionId = randomBytes(32).toString("hex");

  const signature = sessionSignature(
    sessionId,
    config.password,
    config.namespace
  );

  const cookieStore = await cookies();

  const previousSession =
    cookieStore.get(config.cookieName)?.value;

  try {
    if (
      previousSession &&
      validSessionId(previousSession)
    ) {
      await redis.del(
        `${config.keyPrefix}:session:${previousSession}`
      );
    }

    await redis.setex(
      `${config.keyPrefix}:session:${sessionId}`,
      SESSION_DURATION,
      signature
    );
  } catch {
    console.error("[AUTH] Session creation failed.");

    return {
      error: "Authentication service unavailable."
    };
  }

  cookieStore.set(config.cookieName, sessionId, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION
  });

  console.log("[AUTH] Admin login successful.");

  return { success: true };
}

// ADMIN LOGOUT

export async function logout() {
  const config = getAuthConfig();
  const cookieStore = await cookies();

  if (!config) {
    cookieStore.delete("pta_admin_session_development");
    cookieStore.delete("pta_admin_session_production");
    cookieStore.delete("admin_session_pta");

    return { success: false };
  }

  const sessionId =
    cookieStore.get(config.cookieName)?.value;

  let revoked = true;

  try {
    if (sessionId && validSessionId(sessionId)) {
      await redis.del(
        `${config.keyPrefix}:session:${sessionId}`
      );
    }
  } catch {
    revoked = false;
    console.error("[AUTH] Session revocation failed.");
  } finally {
    cookieStore.delete(config.cookieName);
    cookieStore.delete("admin_session_pta");
  }

  return { success: revoked };
}

// ADMIN SESSION VALIDATION

export async function checkSession() {
  const config = getAuthConfig();

  if (!config) return false;

  const cookieStore = await cookies();

  const sessionId =
    cookieStore.get(config.cookieName)?.value;

  if (!sessionId || !validSessionId(sessionId)) {
    return false;
  }

  try {
    const storedSignature = await redis.get<string>(
      `${config.keyPrefix}:session:${sessionId}`
    );

    if (typeof storedSignature !== "string") {
      return false;
    }

    const expectedSignature = sessionSignature(
      sessionId,
      config.password,
      config.namespace
    );

    return secureCompare(
      storedSignature,
      expectedSignature
    );
  } catch {
    return false;
  }
}

// CREATOR MANAGEMENT

export async function getCreatorsAction() {
  const isAdmin = await checkSession();

  if (!isAdmin) throw new Error("Unauthorized");

  return await getCreatorsFromDb();
}

export async function saveCreatorsAction(
  creators: Creator[]
) {
  const isAdmin = await checkSession();

  if (!isAdmin) throw new Error("Unauthorized");

  try {
    z.array(CreatorSchema).parse(creators);

    console.log("[CREATOR SAVE] Validation passed");

    if (!(await saveCreatorsToDb(creators))) {
      console.error("[CREATOR SAVE] Database save failed");

      return { error: "Database save failed." };
    }

    console.log("[CREATOR SAVE] Successfully saved");

    return { success: true };
  } catch {
    console.error("[CREATOR SAVE] Save failed.");

    return { error: "Creator save failed." };
  }
}

// SITE SETTINGS MANAGEMENT

export async function getSiteSettingsAction() {
  const isAdmin = await checkSession();

  if (!isAdmin) throw new Error("Unauthorized");

  return await getSiteSettingsFromDb();
}

export async function saveSiteSettingsAction(
  settings: SiteSettings
) {
  const isAdmin = await checkSession();

  if (!isAdmin) throw new Error("Unauthorized");

  try {
    SiteSettingsSchema.parse(settings);

    if (!(await saveSiteSettingsToDb(settings))) {
      return { error: "Database save failed." };
    }

    return { success: true };
  } catch {
    return { error: "Site settings save failed." };
  }
}

// NEWS MANAGEMENT

export async function getNewsAction() {
  const isAdmin = await checkSession();

  if (!isAdmin) throw new Error("Unauthorized");

  return await getNewsFromDb();
}

export async function saveNewsAction(news: Article[]) {
  const isAdmin = await checkSession();

  if (!isAdmin) throw new Error("Unauthorized");

  try {
    z.array(ArticleSchema).parse(news);

    if (!(await saveNewsToDb(news))) {
      return { error: "Database save failed." };
    }

    return { success: true };
  } catch {
    return { error: "News save failed." };
  }
}
export async function getDatabaseStatusAction() {
  if (!(await checkSession())) {
    throw new Error("Unauthorized");
  }

  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    return { status: "unconfigured" };
  }

  try {
    const registry = await redis.get<string[]>(
      "pta:creators_registry"
    );

    const legacy = await redis.get<Creator[]>(
      "pta:creators_list"
    );

    return {
      status: "connected",
      registryCount: Array.isArray(registry)
        ? registry.length
        : 0,
      legacyCount: Array.isArray(legacy)
        ? legacy.length
        : 0,
    };
  } catch {
    return { status: "unavailable" };
  }
}
