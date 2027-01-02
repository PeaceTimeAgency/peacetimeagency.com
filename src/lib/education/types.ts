import type { EducationMetricKey } from "./metrics";

export const EDUCATION_CATEGORIES = [
  "Analytics & Growth",
  "Community & Engagement",
  "Streaming & Technology",
  "Monetization",
  "Music Creators",
  "Safety & Guidelines",
  "Content Creation",
  "Getting Started",
] as const;

export type EducationCategory =
  typeof EDUCATION_CATEGORIES[number];

export type EducationStatus = "draft" | "published";

export interface EducationLesson {
  id: string;
  title: string;
  description: string;
  category: EducationCategory;
  content: string;
  youtubeVideoId: string | null;
  discordUrl: string | null;
  metrics: EducationMetricKey[];
  status: EducationStatus;
  featured: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  revision: number;
}

export interface EducationLessonInput {
  title: string;
  description: string;
  category: EducationCategory;
  content: string;
  youtubeVideoId: string | null;
  discordUrl: string | null;
  metrics: EducationMetricKey[];
  featured: boolean;
}
