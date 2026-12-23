"use server";

import { Redis } from "@upstash/redis";
import { loginCreator } from "@/lib/creator-auth";

interface CreatorIdentity {
  id: string;
  handle: string;
}

function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

async function findCreatorId(
  username: string
): Promise<string | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error("Creator database unavailable.");
  }

  const redis = new Redis({ url, token });
  const normalized = normalizeUsername(username);

  if (!normalized) {
    return null;
  }

  const registry = await redis.get<string[]>(
    "pta:creators_registry"
  );

  let creators: (CreatorIdentity | null)[] = [];

  if (Array.isArray(registry) && registry.length > 0) {
    const pipeline = redis.pipeline();

    for (const id of registry) {
      pipeline.get(`pta:creator:${id}`);
    }

    creators = await pipeline.exec<
      (CreatorIdentity | null)[]
    >();
  } else {
    const legacy = await redis.get<CreatorIdentity[]>(
      "pta:creators_list"
    );

    creators = Array.isArray(legacy) ? legacy : [];
  }

  const matches = creators.filter(
    (creator): creator is CreatorIdentity =>
      creator !== null &&
      typeof creator.id === "string" &&
      typeof creator.handle === "string" &&
      normalizeUsername(creator.handle) === normalized
  );

  if (matches.length !== 1) {
    return null;
  }

  return matches[0].id;
}

export async function loginCreatorAction(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  const username = formData.get("creatorId");
  const password = formData.get("password");

  const invalidCredentials = {
    success: false,
    error: "Invalid login credentials.",
  };

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.trim().length === 0 ||
    username.length > 200 ||
    password.length < 12 ||
    password.length > 128
  ) {
    return invalidCredentials;
  }

  try {
    const creatorId = await findCreatorId(username);

    if (!creatorId) {
      return invalidCredentials;
    }

    const result = await loginCreator(
      creatorId,
      password
    );

    if (!result.success) {
      return {
        success: false,
        error:
          result.error || "Invalid login credentials.",
      };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Unable to sign in. Please try again.",
    };
  }
}
