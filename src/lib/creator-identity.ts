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


export interface ApprovedCreatorIdentity {
  tiktokCreatorId: string;
  internalId: string;
  approvedAt: string;
  rosterImportId: string;
}

function identityPrefix() {
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  if ((namespace !== "development" && namespace !== "production") ||
      !process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error("Creator identity database unavailable.");
  }
  return `pta:creator-identity:v1:${namespace}`;
}

// Call only from an authenticated owner action after explicit identity review.
export async function approveCreatorIdentity(input: {
  tiktokCreatorId: string;
  rosterImportId: string;
  internalId: string | null;
}): Promise<ApprovedCreatorIdentity> {
  const prefix = identityPrefix();
  if (typeof input.tiktokCreatorId !== "string" || !/^[0-9]{1,30}$/.test(input.tiktokCreatorId) ||
      typeof input.rosterImportId !== "string" || input.rosterImportId.length > 100 ||
      (input.internalId !== null && (typeof input.internalId !== "string" ||
        !input.internalId.trim() || input.internalId.length > 200))) {
    throw new Error("Invalid identity request.");
  }
  const preview = await previewCreatorIdentityMatches();
  if (preview.rosterImportId !== input.rosterImportId) throw new Error("Roster changed. Refresh and review again.");
  const match = preview.matches.find(item => item.tiktokCreatorId === input.tiktokCreatorId);
  if (!match || match.status === "ambiguous") throw new Error("Identity requires manual investigation.");
  const isNew = input.internalId === null;
  if (isNew ? match.status !== "unmatched" :
      match.status !== "candidate" || match.candidateInternalIds[0] !== input.internalId) {
    throw new Error("Identity selection no longer matches the reviewed record.");
  }
  const internalId = input.internalId ?? `tiktok:${input.tiktokCreatorId}`;
  const namespace = process.env.PTA_ANALYTICS_NAMESPACE;
  const encoded = encodeURIComponent(internalId);
  const identity: ApprovedCreatorIdentity = {
    tiktokCreatorId: input.tiktokCreatorId,
    internalId,
    approvedAt: new Date().toISOString(),
    rosterImportId: input.rosterImportId,
  };
  const result = await redis.eval<string[], number>(`
    local snapshot = redis.call('GET', KEYS[1])
    if not snapshot or cjson.decode(snapshot).importId ~= ARGV[1] then return -1 end
    if redis.call('EXISTS', KEYS[2]) == 1 or redis.call('EXISTS', KEYS[3]) == 1 then return -2 end
    if ARGV[4] == 'new' then
      if redis.call('EXISTS', KEYS[4], KEYS[5], KEYS[6], KEYS[7]) > 0 then return -2 end
      local registry = redis.call('GET', KEYS[8])
      if registry then
        for _, id in ipairs(cjson.decode(registry)) do
          if id == ARGV[3] then return -2 end
        end
      end
      local legacy = redis.call('GET', KEYS[9])
      if legacy then
        for _, profile in ipairs(cjson.decode(legacy)) do
          if profile.id == ARGV[3] then return -2 end
        end
      end
    else
      local registry = redis.call('GET', KEYS[8])
      local found = false
      local function matches(profile)
        return profile and profile.id == ARGV[3] and type(profile.handle) == 'string' and
          string.lower(string.gsub(string.match(profile.handle, '^%s*(.-)%s*$'), '^@', '')) == ARGV[5]
      end
      if registry then
        for _, id in ipairs(cjson.decode(registry)) do
          if id == ARGV[3] then
            local raw = redis.call('GET', KEYS[6])
            found = raw and matches(cjson.decode(raw))
          end
        end
      else
        local legacy = redis.call('GET', KEYS[9])
        if legacy then
          for _, profile in ipairs(cjson.decode(legacy)) do
            if matches(profile) then found = true end
          end
        end
      end
      if not found then return -1 end
    end
    redis.call('SET', KEYS[2], ARGV[2])
    redis.call('SET', KEYS[3], ARGV[2])
    return 1
  `, [
    `pta:roster:v1:${namespace}:snapshot`,
    `${prefix}:tiktok:${input.tiktokCreatorId}`,
    `${prefix}:internal:${encoded}`,
    `pta:creator-auth:v1:${namespace}:account:${encoded}`,
    `pta:creator-auth:v1:${namespace}:invitation:${encoded}`,
    `pta:creator:${internalId}`,
    `pta:analytics:v1:${namespace}:creator:${encoded}:sessions`,
    "pta:creators_registry", "pta:creators_list",
  ], [input.rosterImportId, JSON.stringify(identity), internalId, isNew ? "new" : "existing", match.username]);
  if (result !== 1) throw new Error(result === -1 ? "Roster changed. Refresh and review again." : "Identity already exists or conflicts with existing data.");
  return identity;
}


// Approved mappings must agree in both directions. Never infer authorization from a handle.
export async function getApprovedIdentityByInternalId(internalId: string): Promise<ApprovedCreatorIdentity | null> {
  const prefix = identityPrefix();
  const link = await redis.get<ApprovedCreatorIdentity>(`${prefix}:internal:${encodeURIComponent(internalId)}`);
  if (link === null) return null;
  if (link.internalId !== internalId || typeof link.tiktokCreatorId !== "string" || !/^[0-9]{1,30}$/.test(link.tiktokCreatorId)) throw new Error("Invalid identity mapping.");
  const reverse = await redis.get<ApprovedCreatorIdentity>(`${prefix}:tiktok:${link.tiktokCreatorId}`);
  if (!reverse || reverse.internalId !== internalId || reverse.tiktokCreatorId !== link.tiktokCreatorId) throw new Error("Conflicting identity mapping.");
  return link;
}

export async function isCreatorEligible(internalId: string): Promise<boolean> {
  const link = await getApprovedIdentityByInternalId(internalId);
  if (link) {
    const roster = await getAgencyRoster();
    return !!roster && roster.creators.filter(c => c.tiktokCreatorId === link.tiktokCreatorId).length === 1;
  }
  if (internalId.startsWith("tiktok:")) return false;
  return (await readWebsiteIdentities()).some(c => c.id === internalId);
}

export async function resolveCreatorLoginHandle(handle: string): Promise<string | null> {
  const prefix = identityPrefix();
  const [roster, website] = await Promise.all([getAgencyRoster(), readWebsiteIdentities()]);
  const matches = roster?.creators.filter(c => normalizeHandle(c.username) === handle) ?? [];
  if (matches.length > 1) return null;
  const candidates = new Set<string>();
  if (matches.length === 1) {
    const tiktokId = matches[0].tiktokCreatorId;
    const link = await redis.get<ApprovedCreatorIdentity>(`${prefix}:tiktok:${tiktokId}`);
    if (link !== null) {
      if (link.tiktokCreatorId !== tiktokId || typeof link.internalId !== "string") return null;
      const verified = await getApprovedIdentityByInternalId(link.internalId);
      if (!verified || verified.tiktokCreatorId !== tiktokId) return null;
      candidates.add(link.internalId);
    }
  }
  for (const profile of website.filter(c => c.handle === handle)) {
    const link = await getApprovedIdentityByInternalId(profile.id);
    // Linked accounts use the current roster handle, not a stale website handle.
    if (!link && !profile.id.startsWith("tiktok:")) candidates.add(profile.id);
  }
  return candidates.size === 1 ? [...candidates][0] : null;
}

export async function getApprovedIdentityByTikTokId(
  tiktokCreatorId: string
): Promise<ApprovedCreatorIdentity | null> {
  if (
    typeof tiktokCreatorId !== "string" ||
    !/^[0-9]{1,30}$/.test(tiktokCreatorId)
  ) {
    throw new Error("Invalid TikTok creator ID.");
  }

  const prefix = identityPrefix();

  const link = await redis.get<ApprovedCreatorIdentity>(
    `${prefix}:tiktok:${tiktokCreatorId}`
  );

  if (link === null) {
    return null;
  }

  if (
    link.tiktokCreatorId !== tiktokCreatorId ||
    typeof link.internalId !== "string" ||
    !link.internalId.trim() ||
    link.internalId.length > 200
  ) {
    throw new Error("Invalid creator identity mapping.");
  }

  const verified = await getApprovedIdentityByInternalId(
    link.internalId
  );

  if (
    !verified ||
    verified.tiktokCreatorId !== tiktokCreatorId
  ) {
    throw new Error("Conflicting creator identity mapping.");
  }

  return verified;
}
