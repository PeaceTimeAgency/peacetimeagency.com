import { getAnalyticsRedis } from "./db";

const REVISION_PREFIX = "pta:analytics:backstage:v1";

export function getBackstageRevisionKey(
  creatorId: string
): string {
  if (!creatorId.trim()) {
    throw new Error("Creator ID is required.");
  }

  const environment =
    process.env.PTA_ANALYTICS_NAMESPACE;

  if (
    environment !== "production" &&
    environment !== "development"
  ) {
    throw new Error(
      "Analytics environment is not configured."
    );
  }

  return `${REVISION_PREFIX}:${environment}:creator:${encodeURIComponent(creatorId)}:revision`;
}

export function validateBackstageRevision(
  value: unknown
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    throw new Error("Invalid analytics revision.");
  }

  return value;
}

export async function getBackstageRevision(
  creatorId: string
): Promise<number> {
  const key = getBackstageRevisionKey(creatorId);
  const redis = getAnalyticsRedis();

  const value = await redis.get<number>(key);

  if (value === null) {
    return 0;
  }

  return validateBackstageRevision(value);
}
