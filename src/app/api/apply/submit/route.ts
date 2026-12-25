
import { NextRequest, NextResponse } from "next/server";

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

    const body = await req.json();
    const { recruiterId, answers } = body;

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
