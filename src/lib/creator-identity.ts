import "server-only";

import { redis } from "@/lib/redis";
import { getAgencyRoster } from "@/lib/roster/db";

type WebsiteIdentity = { id: string; handle: string };

function normalizeHandle(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

function validateProfile(value: unknown): WebsiteIdentity {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid website creator record.");
  }
  const profile = value as Partial<WebsiteIdentity>;
  if (typeof profile.id !== "string" || !profile.id.trim() ||
      profile.id.length > 200 || typeof profile.handle !== "string") {
    throw new Error("Invalid website creator identity.");
  }
  return { id: profile.id, handle: normalizeHandle(profile.handle) };
}

async function readWebsiteIdentities(): Promise<WebsiteIdentity[]> {
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  if ((namespace !== "development" && namespace !== "production") ||
      !process.env.UPSTASH_REDIS_REST_URL ||
      !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error("Creator identity database unavailable.");
  }
  const registry = await redis.get<unknown>("pta:creators_registry");
  let profiles: WebsiteIdentity[];
  if (registry !== null) {
    if (!Array.isArray(registry) || registry.length > 5000 ||
        registry.some((id) => typeof id !== "string" || !id.trim() || id.length > 200) ||
        new Set(registry).size !== registry.length) {
      throw new Error("Invalid website creator registry.");
    }
    profiles = [];
    for (let offset = 0; offset < registry.length; offset += 50) {
      const batch = registry.slice(offset, offset + 50);
      const records = await Promise.all(batch.map(async (id: string) => {
        const profile = validateProfile(await redis.get<unknown>(`pta:creator:${id}`));
        if (profile.id !== id) throw new Error("Website creator ID mismatch.");
        return profile;
      }));
      profiles.push(...records);
    }
  } else {
    const legacy = await redis.get<unknown>("pta:creators_list");
    if (!Array.isArray(legacy) || legacy.length > 5000) {
      throw new Error("No verified website creator registry available.");
    }
    profiles = legacy.map(validateProfile);
  }
  if (new Set(profiles.map((profile) => profile.id)).size !== profiles.length) {
    throw new Error("Duplicate website creator IDs.");
  }
  return profiles;
}

// Suggestions only. Never use username matches to authorize accounts.
export async function previewCreatorIdentityMatches() {
  const [website, roster] = await Promise.all([
    readWebsiteIdentities(),
    getAgencyRoster(),
  ]);
  if (!roster) throw new Error("Import an agency roster first.");

  const matches = roster.creators.map((creator) => {
    const username = normalizeHandle(creator.username);
    const candidates = website.filter((profile) => profile.handle === username);
    const rosterCount = roster.creators.filter((item) =>
      normalizeHandle(item.username) === username).length;
    const status = candidates.length > 1 || rosterCount > 1
      ? "ambiguous" as const
      : candidates.length === 1 ? "candidate" as const : "unmatched" as const;
    return {
      tiktokCreatorId: creator.tiktokCreatorId,
      username,
      status,
      candidateInternalIds: candidates.map((profile) => profile.id),
    };
  });

  return {
    rosterImportId: roster.importId,
    websiteCount: website.length,
    rosterCount: roster.creatorCount,
    matches,
    websiteOnly: website.filter((profile) =>
      !roster.creators.some((creator) => normalizeHandle(creator.username) === profile.handle)),
  };
}
