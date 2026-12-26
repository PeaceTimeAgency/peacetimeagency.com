
import { NextRequest, NextResponse } from "next/server";
import { redis } from "@/lib/redis";

export async function POST(req: NextRequest) {
  try {
    const webhookUrl = process.env.DISCORD_APPLY_WEBHOOK_URL;

    if (!webhookUrl) {
      console.error("Application webhook is not configured.");

      return NextResponse.json(
        { error: "Application service is temporarily unavailable." },
        { status: 503 }
      );
    }

    const attempts = await redis.eval<number[], number>(
      `
      local count = redis.call("INCR", KEYS[1])
      if count == 1 or redis.call("TTL", KEYS[1]) < 0 then
        redis.call("EXPIRE", KEYS[1], ARGV[1])
      end
      return count
      `,
      ["pta:apply:rate:global"],
      [60]
    );

    if (attempts > 20) {
      return NextResponse.json(
        { error: "Too many requests. Please try again in one minute." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    const invalid = () => NextResponse.json(
      { error: "Invalid or oversized application." },
      { status: 400 }
    );

    if (!req.body) return invalid();

    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 32768) {
          await reader.cancel();
          return invalid();
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return invalid();
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return invalid();
    }

    const { recruiterId, answers } = body;

    if (
      !answers ||
      typeof answers !== "object" ||
      Array.isArray(answers) ||
      Object.keys(answers).length === 0 ||
      Object.keys(answers).length > 50
    ) {
      return invalid();
    }

    if (
      recruiterId != null &&
      (typeof recruiterId !== "string" || recruiterId.length > 100)
    ) {
      return invalid();
    }

    for (const [question, answer] of Object.entries(answers)) {
      if (!question.trim() || question.length > 300) return invalid();

      if (
        typeof answer !== "string" &&
        !(Array.isArray(answer) &&
          answer.every(item => typeof item === "string"))
      ) {
        return invalid();
      }

      const text = Array.isArray(answer) ? answer.join(", ") : answer;
      if (question.length + text.length + 7 > 1000) return invalid();
    }

    if (!Object.values(answers).some(answer =>
      Array.isArray(answer)
        ? answer.some(item => item.trim())
        : typeof answer === "string" && answer.trim()
    )) return invalid();

    const fields = [];

    let currentField = {
      name: "Applicant Responses",
      value: "",
    };

    if (answers && typeof answers === "object") {
      for (const [question, answer] of Object.entries(answers)) {
        if (!question || answer === undefined || answer === "") {
          continue;
        }

        const answerStr = Array.isArray(answer)
          ? answer.join(", ")
          : String(answer);

        const entry = `**${question}**\n${answerStr}\n\n`;

        if (currentField.value.length + entry.length > 1000) {
          fields.push({ ...currentField });

          currentField = {
            name: "Responses (Cont.)",
            value: entry,
          };
        } else {
          currentField.value += entry;
        }
      }
    }

    if (currentField.value) {
      fields.push(currentField);
    }

    if (recruiterId) {
      fields.push({
        name: "🤝 Recruiter",
        value: `Managed by recruiter: **${recruiterId}**`,
      });
    }

    if (
      fields.length > 25 ||
      fields.reduce((sum, field) =>
        sum + field.name.length + field.value.length, 0
      ) > 5500
    ) {
      return invalid();
    }

    const embed = {
      title: "🚀 New Creator Intake Form Submitted!",
      color: 0xE11D48,
      description:
        "A new creator has applied to join **Peace Time Agency**.",
      fields,
      timestamp: new Date().toISOString(),
      footer: {
        text: "Peace Time Agency • Talent Intake System",
      },
    };

    const discordPayload = {
      embeds: [embed],
      allowed_mentions: {
        parse: [],
      },
    };

    const discordResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(discordPayload),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });

    if (!discordResponse.ok) {
      console.error(
        "Application webhook failed:",
        discordResponse.status
      );

      throw new Error("Application notification failed.");
    }

    return NextResponse.json({ success: true });

  } catch {
    console.error("Application submission failed.");

    return NextResponse.json(
      {
        error:
          "Failed to submit application. Please try again later.",
      },
      { status: 500 }
    );
  }
}
