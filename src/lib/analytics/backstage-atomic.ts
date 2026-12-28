export const BACKSTAGE_ATOMIC_WRITE = `
local expected = tonumber(ARGV[1])

if not expected or expected < 0
  or expected ~= math.floor(expected)
  or expected >= 9007199254740991 then
  return {"invalid_revision"}
end

local revisionType = redis.call("TYPE", KEYS[3]).ok
local dailyType = redis.call("TYPE", KEYS[1]).ok
local monthlyType = redis.call("TYPE", KEYS[2]).ok

if revisionType ~= "none" and revisionType ~= "string" then
  return {"invalid_storage"}
end

if dailyType ~= "none" and dailyType ~= "hash" then
  return {"invalid_storage"}
end

if monthlyType ~= "none" and monthlyType ~= "hash" then
  return {"invalid_storage"}
end

local rawRevision = redis.call("GET", KEYS[3])
local current = 0

if rawRevision then
  if not string.match(rawRevision, "^%d+$") then
    return {"invalid_revision"}
  end

  current = tonumber(rawRevision)

  if not current or current < 0
    or current ~= math.floor(current)
    or current > 9007199254740991 then
    return {"invalid_revision"}
  end
end

if current ~= expected then
  return {"conflict", string.format("%.0f", current)}
end

local daily = cjson.decode(ARGV[2])
local monthly = cjson.decode(ARGV[3])

if type(daily) ~= "table"
  or type(monthly) ~= "table" then
  return {"invalid_payload"}
end

local dailyCount = 0
local monthlyCount = 0

for field, value in pairs(daily) do
  if type(field) ~= "string"
    or type(value) ~= "string"
    or not string.match(field, "^%d%d%d%d%-%d%d%-%d%d$") then
    return {"invalid_payload"}
  end

  dailyCount = dailyCount + 1
end

for field, value in pairs(monthly) do
  if type(field) ~= "string"
    or type(value) ~= "string"
    or not string.match(field,
      "^%d%d%d%d%-%d%d%-%d%d:%d%d%d%d%-%d%d%-%d%d$") then
    return {"invalid_payload"}
  end

  monthlyCount = monthlyCount + 1
end

if dailyCount > 31 or monthlyCount > 1 then
  return {"invalid_payload"}
end

if dailyCount == 0 and monthlyCount == 0 then
  return {"unchanged", string.format("%.0f", current)}
end

for field, value in pairs(daily) do
  redis.call("HSET", KEYS[1], field, value)
end

for field, value in pairs(monthly) do
  redis.call("HSET", KEYS[2], field, value)
end

local nextRevision = string.format("%.0f", current + 1)

redis.call("SET", KEYS[3], nextRevision)

return {
  "saved",
  nextRevision,
  tostring(dailyCount),
  tostring(monthlyCount)
}
`;
