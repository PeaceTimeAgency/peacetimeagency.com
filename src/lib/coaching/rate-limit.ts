
import "server-only";

import { createHash } from "node:crypto";

import {
  getCoachingDatabase,
} from "./db";


type CoachingOperation =
  | "directory"
  | "availability"
  | "booking"
  | "cancellation"
  | "rescheduling"
  | "staff_availability"
  | "staff_rescheduling"
  | "staff_rescheduling"
  | "staff_notes";


const LIMITS = {
 
  directory: {
    accountLimit: 20,
    globalLimit: 300,
    windowSeconds: 60,
  },
  availability: {
    accountLimit: 30,
    globalLimit: 500,
    windowSeconds: 60,
  },
  booking: {
    accountLimit: 5,
    globalLimit: 100,
    windowSeconds: 60,
  },
  cancellation: {
    accountLimit: 5,
    globalLimit: 100,
    windowSeconds: 60,
  },
  
  rescheduling: {
    accountLimit: 5,
    globalLimit: 100,
    windowSeconds: 60,
  },
    staff_availability: {
    accountLimit: 30,
    globalLimit: 500,
    windowSeconds: 60,
  },
    staff_rescheduling: {
    accountLimit: 10,
    globalLimit: 100,
    windowSeconds: 60,
  },
  staff_notes: {
    accountLimit: 10,
    globalLimit: 100,
    windowSeconds: 60,
  },


} as const;


export class CoachingRateLimitError
  extends Error {
  constructor() {
    super(
      "Too many coaching requests. " +
      "Please wait a minute and try again."
    );

    this.name = "CoachingRateLimitError";
  }
}

export async function enforceCoachingRateLimit(
  creatorId: string,
  operation: CoachingOperation
): Promise<void> {
  if (
    typeof creatorId !== "string" ||
    !creatorId.trim() ||
    creatorId.length > 200 ||
    !Object.prototype.hasOwnProperty.call(
      LIMITS,
      operation
    )
  ) {
    throw new Error(
      "Invalid coaching rate limit request."
    );
  }

  const { redis, prefix } =
    getCoachingDatabase();

  const settings = LIMITS[operation];

  const identityHash = createHash("sha256")
    .update(creatorId)
    .digest("hex");

  const accountKey =
    `${prefix}:rate:${operation}:account:${identityHash}`;

  const globalKey =
    `${prefix}:rate:${operation}:global`;

  const result = await redis.eval<
    number[],
    number
  >(
    `
    local accountLimit = tonumber(ARGV[1])
    local globalLimit = tonumber(ARGV[2])
    local windowSeconds = tonumber(ARGV[3])

    local accountCount = tonumber(
      redis.call("GET", KEYS[1]) or "0"
    )

    local globalCount = tonumber(
      redis.call("GET", KEYS[2]) or "0"
    )

    if accountCount >= accountLimit then
      return 0
    end

    if globalCount >= globalLimit then
      return 0
    end

    local nextAccount =
      redis.call("INCR", KEYS[1])

    if nextAccount == 1 or
       redis.call("TTL", KEYS[1]) < 0 then
      redis.call(
        "EXPIRE",
        KEYS[1],
        windowSeconds
      )
    end

    local nextGlobal =
      redis.call("INCR", KEYS[2])

    if nextGlobal == 1 or
       redis.call("TTL", KEYS[2]) < 0 then
      redis.call(
        "EXPIRE",
        KEYS[2],
        windowSeconds
      )
    end

    return 1
    `,
    [accountKey, globalKey],
    [
      settings.accountLimit,
      settings.globalLimit,
      settings.windowSeconds,
    ]
  );

  if (result === 0) {
    throw new CoachingRateLimitError();
  }

  if (result !== 1) {
    throw new Error(
      "Coaching request protection unavailable."
    );
  }
}
