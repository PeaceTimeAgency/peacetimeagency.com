
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const webhookUrl = process.env.DISCORD_CARDFORM_WEBHOOK_URL;

    if (!webhookUrl) {
      console.error("Creator card webhook is not configured.");

      return NextResponse.json(
        { error: "Creator card service is temporarily unavailable." },
        { status: 503 }
      );
    }

    const body = await req.json();

    const {
      displayName,
      bio,
      tiktokHandle,
      tiktokLiveLink,
      categories,
      affiliation,
      selectedPlatforms,
      socialDetails,
      mediaLinks,
    } = body;

    // Formatting social links
    let socialLinksString = "None";

    if (Array.isArray(selectedPlatforms) && selectedPlatforms.length > 0) {
      socialLinksString = selectedPlatforms
        .map((p: string) => {
          const detail = socialDetails?.[p] || {};
          const platformName = p.toUpperCase();
          const label = detail.label ? ` (${detail.label})` : "";
          const usernameStr = detail.username ? ` ${detail.username}` : "";
          const linkStr = detail.link ? ` - [Link](${detail.link})` : "";

          return `**${platformName}${label}:**${usernameStr}${linkStr}`;
        })
        .join("\n");
    }

    const embed = {
      title: "🪪 New Creator Card Request!",
      color: 0xFF3C5F,
      description: `**${displayName}** has submitted their information for a Creator Card.`,
      fields: [
        {
          name: "👤 Core Info",
          value: `**Display Name:** ${displayName}\n**Affiliation:** ${affiliation}\n**TikTok:** [@${tiktokHandle}](https://tiktok.com/@${tiktokHandle})\n**Live Link:** [View Live](${tiktokLiveLink})`,
          inline: false,
        },
        {
          name: "📝 Bio",
          value: bio || "No bio provided.",
          inline: false,
        },
        {
          name: "🏷️ Categories",
          value: Array.isArray(categories)
            ? categories.join(", ") || "None selected"
            : "None selected",
          inline: true,
        },
        {
          name: "🔗 Social Links",
          value: socialLinksString,
          inline: false,
        },
        {
          name: "🖼️ Media Uploads",
          value:
            mediaLinks ||
            "No photo links provided. (Check Discord for video DMs)",
          inline: false,
        },
      ],
      timestamp: new Date().toISOString(),
      footer: {
        text: "Peace Time Agency • Creator Card System",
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
        "Creator card webhook failed:",
        discordResponse.status
      );

      throw new Error("Creator card notification failed.");
    }

    return NextResponse.json({ success: true });

  } catch {
    console.error("Creator card submission failed.");

    return NextResponse.json(
      { error: "Failed to submit form. Please try again later." },
      { status: 500 }
    );
  }
}
