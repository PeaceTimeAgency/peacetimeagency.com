import { randomBytes, createHash } from "node:crypto";
import { getStaffDatabase } from "./db";
import { validStaffId } from "./accounts";
import { getStaffSession } from "./auth";
import { hashStaffPassword, validStaffPassword } from "./password";

const TTL = 1800;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const validToken = (token: unknown): token is string =>
  typeof token === "string" && /^[a-f0-9]{64}$/.test(token);

const ownerGuard = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
  local raw = redis.call('GET', KEYS[2])
  if not raw then return 0 end
  local owner = cjson.decode(raw)
  if owner.id ~= ARGV[1] or owner.role ~= 'owner' or
     owner.accessStatus ~= 'active' or owner.sessionVersion ~= tonumber(ARGV[2]) then return 0 end
`;
const targetGuard = `
  local raw = redis.call('GET', KEYS[1])
  if not raw then return 0 end
  local account = cjson.decode(raw)
  if account.id ~= ARGV[1] or account.accessStatus ~= 'active' or
     (account.role ~= 'manager' and account.role ~= 'general_manager' and account.role ~= 'education_manager' and account.role ~= 'recruiter') or
     type(account.sessionVersion) ~= 'number' or account.sessionVersion < 0 or
     account.sessionVersion ~= math.floor(account.sessionVersion) or
     account.sessionVersion >= 9007199254740991 then return 0 end
  local resetRaw = redis.call('GET', KEYS[2])
  if not resetRaw then return 0 end
  local reset = cjson.decode(resetRaw)
  if reset.staffId ~= ARGV[1] or reset.tokenHash ~= ARGV[2] or
     reset.sessionVersion ~= account.sessionVersion or
     reset.expiresAt <= tonumber(ARGV[3]) then return 0 end
`;

export async function createStaffRecovery(staffId: string) {
  const owner = await getStaffSession();
  if (!owner || owner.role !== "owner" || owner.accessStatus !== "active" ||
      !validStaffId(staffId) || staffId === owner.id) throw new Error("Recovery not authorized.");
  const { redis, prefix } = getStaffDatabase();
  const token = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + TTL * 1000;
  const result = await redis.eval<string[], number>(ownerGuard + `
    local raw = redis.call('GET', KEYS[3])
    if not raw then return 0 end
    local account = cjson.decode(raw)
    if account.id ~= ARGV[3] or account.accessStatus ~= 'active' or
       (account.role ~= 'manager' and account.role ~= 'general_manager' and account.role ~= 'education_manager' and account.role ~= 'recruiter') or
       type(account.sessionVersion) ~= 'number' then return 0 end
    local count = redis.call('INCR', KEYS[5])
    if count == 1 then redis.call('EXPIRE', KEYS[5], 900) end
    if count > 30 then return 0 end
    local per = redis.call('INCR', KEYS[6])
    if per == 1 then redis.call('EXPIRE', KEYS[6], 900) end
    if per > 5 then return 0 end
    redis.call('SET', KEYS[4], cjson.encode({staffId=ARGV[3], tokenHash=ARGV[4],
      sessionVersion=account.sessionVersion, expiresAt=tonumber(ARGV[5])}), 'EX', ARGV[6])
    return 1
  `, [`${prefix}:owner`, `${prefix}:account:${owner.id}`, `${prefix}:account:${staffId}`,
      `${prefix}:recovery:${staffId}`, `${prefix}:recovery-issue:global`, `${prefix}:recovery-issue:${staffId}`],
      [owner.id, String(owner.sessionVersion), staffId, digest(token), String(expiresAt), String(TTL)]);
  if (result !== 1) throw new Error("Unable to issue recovery link.");
  return { staffId, token, expiresAt };
}

export async function revokeStaffRecovery(staffId: string): Promise<boolean> {
  const owner = await getStaffSession();
  if (!owner || owner.role !== "owner" || owner.accessStatus !== "active" ||
      !validStaffId(staffId) || staffId === owner.id) throw new Error("Recovery not authorized.");
  const { redis, prefix } = getStaffDatabase();
  const result = await redis.eval<string[], number>(ownerGuard + `
    return redis.call('DEL', KEYS[3]) + 1
  `, [`${prefix}:owner`, `${prefix}:account:${owner.id}`, `${prefix}:recovery:${staffId}`],
  [owner.id, String(owner.sessionVersion)]);
  if (result === 0) throw new Error("Recovery not authorized.");
  return result === 2;
}

export async function validateStaffRecovery(staffId: string, token: string): Promise<boolean> {
  if (!validStaffId(staffId) || !validToken(token)) return false;
  const { redis, prefix } = getStaffDatabase();
  return (await redis.eval<string[], number>(targetGuard + `return 1`,
    [`${prefix}:account:${staffId}`, `${prefix}:recovery:${staffId}`],
    [staffId, digest(token), String(Date.now())])) === 1;
}

export async function resetStaffPassword(staffId: string, token: string, password: string): Promise<boolean> {
  if (!validStaffId(staffId) || !validToken(token) || !validStaffPassword(password)) return false;
  const { redis, prefix } = getStaffDatabase();
  const allowed = await redis.eval<string[], number>(`
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then redis.call('EXPIRE', KEYS[1], 900) end
    if count > 60 then return 0 end
    local per = redis.call('INCR', KEYS[2])
    if per == 1 then redis.call('EXPIRE', KEYS[2], 900) end
    if per > 5 then return 0 end
    return 1
  `, [`${prefix}:recovery-submit:global`, `${prefix}:recovery-submit:${staffId}`], []);
  if (allowed !== 1 || !(await validateStaffRecovery(staffId, token))) return false;
  const passwordHash = await hashStaffPassword(password);
  const result = await redis.eval<string[], number>(targetGuard + `
    account.passwordHash = ARGV[4]
    account.sessionVersion = account.sessionVersion + 1
    account.updatedAt = ARGV[5]
    local encoded = cjson.encode(account)
    if type(account.managementGroups) == 'table' and next(account.managementGroups) == nil then
      encoded = string.gsub(encoded, '"managementGroups":{}', '"managementGroups":[]', 1)
    end
    redis.call('SET', KEYS[1], encoded)
    redis.call('DEL', KEYS[2])
    return 1
  `, [`${prefix}:account:${staffId}`, `${prefix}:recovery:${staffId}`],
  [staffId, digest(token), String(Date.now()), passwordHash, new Date().toISOString()]);
  return result === 1;
}
