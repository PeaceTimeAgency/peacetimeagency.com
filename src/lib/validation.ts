import { z } from "zod";

export const CreatorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2),
  handle: z.string().min(1),
  title: z.string().optional(),
  description: z.string(),
  image: z.string().url().or(
    z.string().regex(/^\/.*$/)
  ),
  category: z.array(z.string()),
  tags: z.array(z.string()),
  tier: z.enum([
    "staff", "top", "new", "recruiter"
  ]).optional(),
  stats: z.object({
    followers: z.string(),
    avgWatchTime: z.string(),
    peakCCV: z.string(),
    totalLikes: z.string(),
  }),
  socials: z.object({
    tiktok: z.string(),
    instagram: z.string().optional(),
    twitter: z.string().optional(),
    youtube: z.string().optional(),
    discord: z.string().optional(),
    twitch: z.string().optional(),
    steam: z.string().optional(),
    website: z.string().optional(),
    x: z.string().optional(),
    threads: z.string().optional(),
    facebook: z.string().optional(),
  }),
  liveUrl: z.string().url()
    .or(z.literal("")).optional(),
  images: z.array(z.string()).optional(),
  mediaAssets: z.array(z.string()).optional(),
  backgroundUrl: z.string().url()
    .or(z.string().regex(/^\/.*$/))
    .or(z.literal("")).optional(),
  backgroundContrast: z.number()
    .min(0).max(100).optional(),
});

export const ApplyFormQuestionSchema = z.object({
  id: z.string(),
  type: z.enum(["text", "textarea", "radio", "checkbox", "select"]),
  question: z.string(),
  required: z.boolean(),
  options: z.array(z.string()).optional(),
  helpText: z.string().optional(),
  showIf: z.object({
    questionId: z.string(),
    equals: z.string()
  }).optional(),
});

export const ApplyPageSchema = z.object({
  title: z.string(),
  description: z.string(),
  certificationText: z.string(),
  questions: z.array(ApplyFormQuestionSchema),
});


export const ArticleSchema = z.object({
  title: z.string().min(5, "Title too short"),
  slug: z.string().min(5),
  date: z.string(),
  excerpt: z.string().min(10),
  content: z.string().min(20),
  image: z.string().url().or(z.string().regex(/^\/.*$/)),
  category: z.string(),
  readTime: z.string(),
});

export const SiteSettingsSchema = z.object({
  hero: z.object({
    headlineLine1: z.string(),
    headlineLine2: z.string(),
    subheadline: z.string(),
    stats: z.array(z.object({
      value: z.string(),
      label: z.string(),
    })),
  }),
  services: z.array(z.object({
    index: z.string(),
    title: z.string(),
    description: z.string(),
    accent: z.string(),
    bar: z.string(),
    tag: z.string(),
  })),
  growthPhases: z.object({
    tag: z.string(),
    title: z.string(),
    titleGradient: z.string(),
    description: z.string(),
    phases: z.array(z.object({
      number: z.string(),
      name: z.string(),
      focus: z.string(),
      role: z.string(),
      accent: z.string(),
      border: z.string(),
      bg: z.string(),
      glow: z.string(),
      connector: z.string(),
    })),
    bottomCallout: z.string(),
  }),
  testimonials: z.object({
    tag: z.string(),
    title: z.string(),
    titleGradient: z.string(),
    items: z.array(z.object({
      videoSrc: z.string(),
      quote: z.string(),
      creatorName: z.string(),
    })),
  }),
  rosterSettings: z.object({
    mainTag: z.string(),
    mainTitle: z.string(),
    mainTitleAccent: z.string(),
    mainDescription: z.string(),
    sections: z.record(z.string(), z.object({
      title: z.string(),
      desc: z.string(),
    })),
  }),
  liveSection: z.object({
    tag: z.string(),
    title: z.string(),
  }),
  faqs: z.array(z.object({
    q: z.string(),
    a: z.string(),
  })),
  footer: z.object({
    tagline: z.string(),
    socials: z.array(z.object({
      platform: z.enum(['tiktok', 'discord', 'instagram', 'youtube', 'twitch', 'website']),
      url: z.string(),
      show: z.boolean(),
    })),
  }),
  applyPage: ApplyPageSchema.optional(),
});
