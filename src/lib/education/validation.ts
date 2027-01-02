import {
  EDUCATION_CATEGORIES,
  type EducationCategory,
  type EducationLessonInput,
} from "./types";

import {
  metricEducation,
  type EducationMetricKey,
} from "./metrics";

function readText(
  value: unknown,
  field: string,
  max: number,
  required = false
): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid ${field}.`);
  }

  const text = value.trim();

  if (text.length > max || (required && !text)) {
    throw new Error(`Invalid ${field} length.`);
  }

  return text;
}

export function parseYouTubeVideoId(
  value: unknown
): string | null {
  if (value === null || value === "") return null;

  const text = readText(value, "YouTube link", 500);

  if (!text) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(text)) {
    return text;
  }

  let url: URL;

  try {
    url = new URL(text);
  } catch {
    throw new Error("Invalid YouTube link.");
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw new Error("Invalid YouTube link.");
  }

  let id: string | null = null;

  if (url.hostname === "youtu.be") {
    id = url.pathname.slice(1);
  } else if (
    ["youtube.com", "www.youtube.com", "m.youtube.com"]
      .includes(url.hostname)
  ) {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      const match = url.pathname.match(
        /^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})\/?$/
      );

      id = match?.[1] ?? null;
    }
  }

  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) {
    throw new Error("Invalid YouTube video ID.");
  }

  return id;
}

export function parseDiscordUrl(
  value: unknown
): string | null {
  if (value === null || value === "") return null;

  const text = readText(value, "Discord link", 500);

  if (!text) return null;

  let url: URL;

  try {
    url = new URL(text);
  } catch {
    throw new Error("Invalid Discord link.");
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hostname !== "discord.com" ||
    !/^\/channels\/\d{17,20}\/\d{17,20}(?:\/\d{17,20})?\/?$/
      .test(url.pathname)
  ) {
    throw new Error("Use a valid Discord channel or message link.");
  }

  return `https://discord.com${url.pathname}`;
}

export function validateEducationLesson(
  input: unknown
): EducationLessonInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid lesson.");
  }

  const data = input as Record<string, unknown>;

  const title = readText(data.title, "title", 150, true);
  const description = readText(
    data.description, "description", 500, true
  );
  const content = readText(
    data.content, "lesson content", 30000
  );

  if (
    typeof data.category !== "string" ||
    !EDUCATION_CATEGORIES.includes(
      data.category as EducationCategory
    )
  ) {
    throw new Error("Invalid education category.");
  }

  if (
    !Array.isArray(data.metrics) ||
    data.metrics.length > 9 ||
    !data.metrics.every(
      metric =>
        typeof metric === "string" &&
        Object.prototype.hasOwnProperty.call(
          metricEducation, metric
        )
    )
  ) {
    throw new Error("Invalid analytics metrics.");
  }

  if (typeof data.featured !== "boolean") {
    throw new Error("Invalid featured status.");
  }

  return {
    title,
    description,
    category: data.category as EducationCategory,
    content,
    youtubeVideoId: parseYouTubeVideoId(data.youtubeVideoId),
    discordUrl: parseDiscordUrl(data.discordUrl),
    metrics: [...new Set(data.metrics)] as EducationMetricKey[],
    featured: data.featured,
  };
}
