const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const Module = require("node:module");

require.extensions[".ts"] = (module, filename) => {
  const result = ts.transpileModule(
    fs.readFileSync(filename, "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }
  );
  module._compile(result.outputText, filename);
};

let staff = {
  id: "test-owner",
  displayName: "Test Owner",
  role: "owner",
  accessStatus: "active",
};

let creator = { creatorId: "test-creator" };
let forceConflict = false;
let databaseFailure = false;

const records = new Map();

const fakeRedis = {
  async hgetall(key) {
    if (databaseFailure) throw new Error("Database unavailable");
    return Object.fromEntries(records.get(key) || []);
  },

  async hget(key, id) {
    if (databaseFailure) throw new Error("Database unavailable");
    return records.get(key)?.get(id) ?? null;
  },

  async hsetnx(key, id, value) {
    if (databaseFailure) throw new Error("Database unavailable");
    if (!records.has(key)) records.set(key, new Map());
    const hash = records.get(key);
    if (hash.has(id)) return 0;
    hash.set(id, value);
    return 1;
  },

  async eval(script, keys, args) {
    if (databaseFailure) throw new Error("Database unavailable");
    if (forceConflict) return -1;

    const [id, revision, value] = args;
    const hash = records.get(keys[0]);
    const raw = hash?.get(id);

    if (!raw) return 0;
    if (JSON.parse(raw).revision !== Number(revision)) return -1;

    hash.set(id, value);
    return 1;
  },
};

// Intercept external dependencies before loading application code.
// No real Redis client or authentication service is loaded.
const originalLoad = Module._load;

Module._load = function(request, parent, isMain) {
  if (request === "server-only") return {};

  if (request === "@/lib/staff/auth") {
    return { getStaffSession: async () => staff };
  }

  if (request === "@/lib/creator-auth") {
    return { getCreatorSession: async () => creator };
  }

  if (request === "@/lib/redis") {
    return { redis: fakeRedis };
  }

  return originalLoad.call(this, request, parent, isMain);
};

// Fake credentials only. No network connection.
process.env.UPSTASH_REDIS_REST_URL = "https://example.invalid";
process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
process.env.PTA_ANALYTICS_NAMESPACE = "development";

const db = require("../src/lib/education/db.ts");
const {
  getEducationStorage,
} = require("../src/lib/education/storage.ts");

const base = {
  title: "Test Lesson",
  description: "Education lifecycle test",
  category: "Analytics & Growth",
  content: "Example educational content.",
  youtubeVideoId: null,
  discordUrl: null,
  metrics: ["averageWatchTime"],
  featured: false,
};

let passed = 0;
let lesson;

async function test(name, run) {
  await run();
  passed++;
  console.log(`PASS: ${name}`);
}

async function main() {
  await test("Development storage namespace", async () => {
    assert.equal(
      getEducationStorage().lessonsKey,
      "pta:education:v1:development:lessons"
    );
  });

  await test("Create draft lesson", async () => {
    lesson = await db.createEducationLesson(base);
    assert.equal(lesson.status, "draft");
    assert.equal(lesson.revision, 1);
    assert.equal(lesson.authorId, staff.id);
    assert.equal(lesson.publishedAt, null);
  });

  await test("Staff can retrieve draft", async () => {
    const result = await db.getManagedLesson(lesson.id);
    assert.deepEqual(result, lesson);
  });

  await test("Draft appears in staff library", async () => {
    assert.equal((await db.listManagedLessons()).length, 1);
  });

  await test("Draft hidden from creator library", async () => {
    assert.equal((await db.listPublishedLessons()).length, 0);
  });

  await test("Direct creator draft access denied", async () => {
    await assert.rejects(
      db.getPublishedLesson(lesson.id),
      /not found/i
    );
  });

  await test("Update draft and increment revision", async () => {
    lesson = await db.updateEducationLesson(
      lesson.id,
      lesson.revision,
      { ...base, title: "Updated Lesson" }
    );
    assert.equal(lesson.title, "Updated Lesson");
    assert.equal(lesson.revision, 2);
  });

  await test("Stale revision rejected", async () => {
    await assert.rejects(
      db.updateEducationLesson(lesson.id, 1, base),
      /changed/i
    );
  });

  await test("Concurrent write conflict rejected", async () => {
    forceConflict = true;
    try {
      await assert.rejects(
        db.updateEducationLesson(
          lesson.id,
          lesson.revision,
          base
        ),
        /another editor/i
      );
    } finally {
      forceConflict = false;
    }

    assert.deepEqual(
      await db.getManagedLesson(lesson.id),
      lesson
    );
  });

  await test("Publish lesson", async () => {
    lesson = await db.setEducationLessonStatus(
      lesson.id,
      lesson.revision,
      "published"
    );
    assert.equal(lesson.status, "published");
    assert.equal(lesson.revision, 3);
    assert.ok(lesson.publishedAt);
  });

  await test("Published lesson visible to creator", async () => {
    assert.deepEqual(
      await db.getPublishedLesson(lesson.id),
      lesson
    );
    assert.equal((await db.listPublishedLessons()).length, 1);
  });

  await test("Published lesson cannot become empty", async () => {
    await assert.rejects(
      db.updateEducationLesson(
        lesson.id,
        lesson.revision,
        { ...base, content: "" }
      ),
      /educational content/i
    );
  });

  await test("Unauthenticated creator access denied", async () => {
    const previous = creator;
    creator = null;

    try {
      await assert.rejects(db.listPublishedLessons());
      await assert.rejects(db.getPublishedLesson(lesson.id));
    } finally {
      creator = previous;
    }
  });

  for (const role of ["manager", "recruiter"]) {
    await test(`Unauthorized ${role} database access denied`, async () => {
      const previous = staff;
      staff = { ...staff, role };

      try {
        await assert.rejects(db.listManagedLessons());
        await assert.rejects(db.getManagedLesson(lesson.id));
        await assert.rejects(db.createEducationLesson(base));
        await assert.rejects(
          db.updateEducationLesson(lesson.id, lesson.revision, base)
        );
        await assert.rejects(
          db.setEducationLessonStatus(
            lesson.id, lesson.revision, "draft"
          )
        );
      } finally {
        staff = previous;
      }
    });
  }

  await test("Suspended staff database access denied", async () => {
    const previous = staff;
    staff = { ...staff, accessStatus: "suspended" };

    try {
      await assert.rejects(db.listManagedLessons());
      await assert.rejects(db.createEducationLesson(base));
    } finally {
      staff = previous;
    }
  });

  await test("Unauthenticated staff database access denied", async () => {
    const previous = staff;
    staff = null;

    try {
      await assert.rejects(db.listManagedLessons());
      await assert.rejects(db.createEducationLesson(base));
    } finally {
      staff = previous;
    }
  });

  await test("Unpublish lesson", async () => {
    lesson = await db.setEducationLessonStatus(
      lesson.id,
      lesson.revision,
      "draft"
    );
    assert.equal(lesson.status, "draft");
    assert.equal(lesson.publishedAt, null);
    assert.equal((await db.listPublishedLessons()).length, 0);
    await assert.rejects(db.getPublishedLesson(lesson.id));
  });

  await test("Empty draft cannot be published", async () => {
    const empty = await db.createEducationLesson({
      ...base,
      content: "",
    });

    await assert.rejects(
      db.setEducationLessonStatus(
        empty.id, empty.revision, "published"
      ),
      /educational content/i
    );
  });

  await test("Video-only lesson can be published", async () => {
    const video = await db.createEducationLesson({
      ...base,
      content: "",
      youtubeVideoId: "AbCdEf12345",
    });

    const result = await db.setEducationLessonStatus(
      video.id, video.revision, "published"
    );

    assert.equal(result.status, "published");
  });

  await test("Invalid lesson ID rejected", async () => {
    await assert.rejects(db.getManagedLesson("invalid-id"));
  });

  await test("Database outage fails safely", async () => {
    databaseFailure = true;

    try {
      await assert.rejects(db.createEducationLesson(base));
      await assert.rejects(db.listPublishedLessons());
    } finally {
      databaseFailure = false;
    }
  });

  await test("Production and development storage isolated", async () => {
    process.env.PTA_ANALYTICS_NAMESPACE = "production";

    try {
      assert.equal((await db.listManagedLessons()).length, 0);
      assert.equal(
        getEducationStorage().lessonsKey,
        "pta:education:v1:production:lessons"
      );
    } finally {
      process.env.PTA_ANALYTICS_NAMESPACE = "development";
    }
  });

  await test("Invalid namespace fails closed", async () => {
    process.env.PTA_ANALYTICS_NAMESPACE = "unknown";

    try {
      assert.throws(() => getEducationStorage());
    } finally {
      process.env.PTA_ANALYTICS_NAMESPACE = "development";
    }
  });

  await test("Missing database credentials fail closed", async () => {
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    try {
      assert.throws(() => getEducationStorage());
    } finally {
      process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
    }
  });

  console.log(`\nALL ${passed} EDUCATION DATABASE TESTS PASSED`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
