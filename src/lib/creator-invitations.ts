import { isCreatorEligible } from "@/lib/creator-identity";
import { Redis } from "@upstash/redis";
import { randomBytes, createHash } from "node:crypto";

const INVITATION_TTL = 48 * 60 * 60;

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
  };
}

function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

function validateCreatorId(creatorId: string) {
  if (
    typeof creatorId !== "string" ||
    !creatorId.trim() ||
    creatorId.length > 200
  ) {
    throw new Error("Invalid creator ID.");
  }
}

export interface CreatorInvitation {
  creatorId: string;
  createdAt: number;
  expiresAt: number;
}

export async function createCreatorInvitation(
  creatorId: string
) {
  const { redis, prefix } = getDatabase();

  validateCreatorId(creatorId);
  if (!(await isCreatorEligible(creatorId))) throw new Error("Creator not found.");

  const encodedId = encodeURIComponent(creatorId);
  const accountKey = `${prefix}:account:${encodedId}`;
  const invitationKey = `${prefix}:invitation:${encodedId}`;

  const token = randomBytes(32).toString("hex");
  const createdAt = Date.now();
  const expiresAt = createdAt + INVITATION_TTL * 1000;

  const invitation = {
    creatorId,
    tokenHash: hashToken(token),
    createdAt,
    expiresAt,
  };

 const result = await redis.eval<(string | number)[], number>(
    `
    if redis.call("EXISTS", KEYS[1]) == 1 then
      return 0
    end

    redis.call(
      "SET",
      KEYS[2],
      ARGV[1],
      "EX",
      tonumber(ARGV[2])
    )

    return 1
    `,
    [accountKey, invitationKey],
    [JSON.stringify(invitation), INVITATION_TTL]
  );

  if (result !== 1) {
    throw new Error("Creator account is already activated.");
  }

  return {
    creatorId,
    token,
    expiresAt,
  };
}

export async function getCreatorInvitation(
  creatorId: string,
  token: string
): Promise<CreatorInvitation | null> {
  validateCreatorId(creatorId);

  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return null;
  }

  const { redis, prefix } = getDatabase();

  const key =
    `${prefix}:invitation:${encodeURIComponent(creatorId)}`;

  const invitation = await redis.get<
    CreatorInvitation & { tokenHash: string }
  >(key);

  if (
    !invitation ||
    invitation.creatorId !== creatorId ||
    invitation.expiresAt <= Date.now() ||
    invitation.tokenHash !== hashToken(token)
  ) {
    return null;
  }

  return {
    creatorId: invitation.creatorId,
    createdAt: invitation.createdAt,
    expiresAt: invitation.expiresAt,
  };
}

export async function revokeCreatorInvitation(
  creatorId: string
) {
  validateCreatorId(creatorId);

  const { redis, prefix } = getDatabase();

  await redis.del(
    `${prefix}:invitation:${encodeURIComponent(creatorId)}`
  );

  return { success: true };
}
