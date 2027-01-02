const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

// Compile TypeScript modules locally for this test process.
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });

  module._compile(result.outputText, filename);
};

const {
  validateEducationLesson,
  parseYouTubeVideoId,
  parseDiscordUrl,
} = require("../src/lib/education/validation.ts");

const {
  canManageEducation,
} = require("../src/lib/education/permissions.ts");

const {
  EDUCATION_CATEGORIES,
} = require("../src/lib/education/types.ts");

const {
  metricEducation,
} = require("../src/lib/education/metrics.ts");

let passed = 0;

function test(name, run) {
  run();
  passed++;
  console.log(`PASS: ${name}`);
}

const base = {
  title: "Test Lesson",
  description: "Educational test content",
  category: "Analytics & Growth",
  content: "Example written lesson.",
  youtubeVideoId: null,
  discordUrl: null,
  metrics: ["averageWatchTime"],
  featured: false,
};

const videoId = "AbCdEf12345";
const discord =
  "https://discord.com/channels/123456789012345678/123456789012345679";

test("Text-only lesson", () => {
  assert.deepEqual(validateEducationLesson(base), base);
});

test("Video-only lesson", () => {
  const result = validateEducationLesson({
    ...base,
    content: "",
    youtubeVideoId: videoId,
  });
  assert.equal(result.youtubeVideoId, videoId);
});

test("Discord-only lesson", () => {
  const result = validateEducationLesson({
    ...base,
    content: "",
    discordUrl: discord,
  });
  assert.equal(result.discordUrl, discord);
});

test("Mixed media lesson", () => {
  const result = validateEducationLesson({
    ...base,
    youtubeVideoId: videoId,
    discordUrl: discord,
  });
  assert.equal(result.content, base.content);
  assert.equal(result.youtubeVideoId, videoId);
  assert.equal(result.discordUrl, discord);
});

test("Empty draft content permitted", () => {
  assert.equal(
    validateEducationLesson({ ...base, content: "" }).content,
    ""
  );
});

test("All eight categories accepted", () => {
  assert.equal(EDUCATION_CATEGORIES.length, 8);
  for (const category of EDUCATION_CATEGORIES) {
    assert.equal(
      validateEducationLesson({ ...base, category }).category,
      category
    );
  }
});

test("All nine analytics metrics accepted", () => {
  const metrics = Object.keys(metricEducation);
  assert.equal(metrics.length, 9);
  assert.equal(
    validateEducationLesson({ ...base, metrics }).metrics.length,
    9
  );
});

test("Duplicate metrics removed", () => {
  assert.equal(
    validateEducationLesson({
      ...base,
      metrics: ["averageWatchTime", "averageWatchTime"],
    }).metrics.length,
    1
  );
});

for (const [field, value] of [
  ["title", ""],
  ["title", "x".repeat(151)],
  ["description", ""],
  ["description", "x".repeat(501)],
  ["content", "x".repeat(30001)],
  ["category", "Invalid Category"],
  ["metrics", ["unknownMetric"]],
  ["metrics", ["__proto__"]],
  ["metrics", ["constructor"]],
  ["metrics", Array(10).fill("averageWatchTime")],
  ["featured", "true"],
]) {
  test(`Reject invalid ${field}: ${String(value).slice(0, 25)}`, () => {
    assert.throws(() =>
      validateEducationLesson({ ...base, [field]: value })
    );
  });
}

for (const url of [
  videoId,
  `https://youtu.be/${videoId}`,
  `https://www.youtube.com/watch?v=${videoId}`,
  `https://www.youtube.com/shorts/${videoId}`,
  `https://www.youtube.com/live/${videoId}`,
  `https://www.youtube.com/embed/${videoId}`,
]) {
  test(`Accept YouTube: ${url}`, () => {
    assert.equal(parseYouTubeVideoId(url), videoId);
  });
}

for (const url of [
  `http://youtube.com/watch?v=${videoId}`,
  `https://youtube.com.evil.example/watch?v=${videoId}`,
  `https://evil.example/watch?v=${videoId}`,
  `https://user@youtube.com/watch?v=${videoId}`,
  "javascript:alert(1)",
  "https://youtu.be/invalid",
]) {
  test(`Reject YouTube: ${url}`, () => {
    assert.throws(() => parseYouTubeVideoId(url));
  });
}

test("Valid Discord channel link", () => {
  assert.equal(parseDiscordUrl(discord), discord);
});

test("Valid Discord message link", () => {
  const message = `${discord}/123456789012345680`;
  assert.equal(parseDiscordUrl(message), message);
});

for (const url of [
  "https://discord.com.evil.example/channels/123/456",
  "https://discord.gg/example",
  "https://discord.com/channels/123/456",
  "javascript:alert(1)",
]) {
  test(`Reject Discord: ${url}`, () => {
    assert.throws(() => parseDiscordUrl(url));
  });
}

for (const role of [
  "owner",
  "general_manager",
  "education_manager",
  "manager",
  "recruiter",
]) {
  test(`Active staff permission: ${role}`, () => {
    assert.equal(
      canManageEducation({ role, accessStatus: "active" }),
      ["owner", "general_manager", "education_manager"].includes(role)
    );
  });

  for (const accessStatus of ["suspended", "removed"]) {
    test(`Deny ${accessStatus} staff: ${role}`, () => {
      assert.equal(
        canManageEducation({ role, accessStatus }),
        false
      );
    });
  }
}

test("Unauthenticated staff denied", () => {
  assert.equal(canManageEducation(null), false);
});

console.log(`\nALL ${passed} EDUCATION TESTS PASSED`);
