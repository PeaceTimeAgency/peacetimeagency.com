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
import { CreatorSchema, ArticleSchema, SiteSettingsSchema } from "@/lib/validation";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";

const SESSIONCookieName = "admin_session_pta";

export async function loginWithPin(pin: string) {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return { error: "Authentication service unavailable." };
  }
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for")?.split(',')[0] || "unknown";
  const rateLimitKey = `login_attempts:${ip}`;

  // Simple Rate Limiting
  try {
    const attempts = await redis.incr(rateLimitKey);
    if (attempts === 1) {
      await redis.expire(rateLimitKey, 60 * 15); // 15 minute window
    }
    if (attempts > 10) {
      return { error: "Too many attempts. Locked for 15 minutes." };
    }
  } catch (e) {
    console.error("Rate limit check failed", e);
    return { error: "Authentication service unavailable." };
  }

  const correctPin = process.env.ADMIN_PIN;
  
  console.log(`[AUTH] Login attempt received.`);
  
  if (!correctPin || typeof pin !== "string" || Buffer.byteLength(pin) !== Buffer.byteLength(correctPin) || !timingSafeEqual(Buffer.from(pin), Buffer.from(correctPin))) {
    console.error("[AUTH] PIN mismatch");
    return { error: "Invalid PIN" };
  }

  // Clear rate limit on success
  try { await redis.del(rateLimitKey); } catch(e) {}

  const sessionId = crypto.randomUUID();
  try {
    await redis.setex(`admin_session:${sessionId}`, 60 * 60 * 24, "valid");
  } catch (error) {
    console.error("Admin session creation failed", error);
    return { error: "Authentication service unavailable." };
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSIONCookieName, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24, // 24 hours
  });

  return { success: true };
}

export async function logout() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSIONCookieName)?.value;
  if (sessionId) {
    await redis.del(`admin_session:${sessionId}`);
  }
  cookieStore.delete(SESSIONCookieName);
  return { success: true };
}

export async function checkSession() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSIONCookieName)?.value;
  if (!sessionId) return false;

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  // If we are missing Redis, we can't verify the session against a database.
  // In development, we'll allow the session to be valid if the cookie exists.
  if (!(redisUrl && redisToken)) {
      return false;
  }

  try {
    const isValid = await redis.get(`admin_session:${sessionId}`);
    return isValid === "valid";
  } catch (e) {
    return false;
  }
}

// Server actions for data manipulation
export async function getCreatorsAction() {
  const isAdmin = await checkSession();
  if (!isAdmin) throw new Error("Unauthorized");
  return await getCreatorsFromDb();
}

export async function saveCreatorsAction(creators: Creator[]) {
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

  } catch (err: any) {
    console.error("[CREATOR SAVE]", err);
    return { error: "Creator save failed." };
  }
}

export async function getSiteSettingsAction() {
  const isAdmin = await checkSession();
  if (!isAdmin) throw new Error("Unauthorized");
  return await getSiteSettingsFromDb();
}

export async function saveSiteSettingsAction(settings: SiteSettings) {
  const isAdmin = await checkSession();
  if (!isAdmin) throw new Error("Unauthorized");
  
  try {
    SiteSettingsSchema.parse(settings);
    if (!(await saveSiteSettingsToDb(settings))) return { error: "Database save failed." };
    return { success: true };
  } catch (err: any) {
    return { error: "Validation failed: " + err.message };
  }
}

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
    if (!(await saveNewsToDb(news))) return { error: "Database save failed." };
    return { success: true };
  } catch (err: any) {
    return { error: "Validation failed: " + err.message };
  }
}
