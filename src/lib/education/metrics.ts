export type MetricEducation = {
  title: string;
  category: string;
  description: string;
  tips: string[];
  relatedResources: string[];
};

export const metricEducation = {
  impressions: {
    title: "Impressions",
    category: "Analytics & Growth",
    description:
      "The number of times your Live is displayed to potential viewers. Impressions represent opportunities to attract people into your stream.",
    tips: [
      "Use a clear and engaging Live title.",
      "Make your stream visually appealing at first glance.",
      "Maintain a consistent streaming schedule.",
      "Create short-form content that introduces people to your Live.",
      "Compare impressions with viewer counts to understand discovery and conversion.",
    ],
    relatedResources: [],
  },
  totalViewers: {
    title: "Total Viewers",
    category: "Analytics & Growth",
    description:
      "The reported number of viewers who entered your Live. This helps you understand how many people your content is reaching.",
    tips: [
      "Give viewers an immediate reason to stay.",
      "Make your content understandable to someone who just joined.",
      "Avoid unnecessary downtime.",
      "Experiment with different content formats and streaming times.",
    ],
    relatedResources: [],
  },
  newFollowers: {
    title: "New Followers",
    category: "Community & Engagement",
    description:
      "The number of new followers gained through your Live. Followers represent opportunities to build a returning audience.",
    tips: [
      "Build a recognizable identity and content style.",
      "Give viewers a reason to return.",
      "Communicate your upcoming streams and content plans.",
      "Make new viewers feel welcome without pressuring them to follow.",
    ],
    relatedResources: [
      "Consistency builds Loyalty",
    ],
  },
  peakConcurrentViewers: {
    title: "Peak Concurrent Viewers",
    category: "Analytics & Growth",
    description:
      "Also known as PCU, this measures the highest number of viewers watching your Live at the same time within a session.",
    tips: [
      "Identify what was happening during your strongest audience peaks.",
      "Repeat content formats that generate genuine interest.",
      "Maintain your energy when your audience begins growing.",
      "Give new arrivals context without interrupting the experience.",
    ],
    relatedResources: [],
  },
  averageConcurrentViewers: {
    title: "Average Concurrent Viewers",
    category: "Analytics & Growth",
    description:
      "Also known as ACU, this reflects the average number of viewers watching your Live simultaneously.",
    tips: [
      "Focus on retaining viewers rather than chasing temporary peaks.",
      "Maintain conversation even during quiet periods.",
      "Create recurring segments that encourage viewers to stay.",
      "Review your content for extended periods of inactivity.",
    ],
    relatedResources: [
      "The Silent Viewer Is Still a Viewer",
      "MORE LIVE HOURS ≠ MORE GROWTH",
    ],
  },
  totalGifts: {
    title: "Total Gifts",
    category: "Monetization",
    description:
      "The reported number of virtual gifts received during your Live. Gift count is different from diamond earnings.",
    tips: [
      "Focus on delivering entertaining and valuable content.",
      "Show genuine appreciation for voluntary support.",
      "Build community traditions that include all viewers.",
      "Never pressure viewers to send gifts.",
    ],
    relatedResources: [
      "Gift Gallery for Beginners",
    ],
  },
  gifters: {
    title: "Gifters",
    category: "Monetization",
    description:
      "The reported number of viewers who sent virtual gifts during your Live. This helps you understand participation in voluntary financial support.",
    tips: [
      "Build meaningful relationships with your entire community.",
      "Recognize support without creating financial pressure.",
      "Avoid relying on a small number of supporters.",
      "Make non-gifting viewers feel equally welcome.",
    ],
    relatedResources: [
      "Building a Strong Gifting Community",
    ],
  },
  commenters: {
    title: "Commenters",
    category: "Community & Engagement",
    description:
      "The reported number of viewers who participated in your Live through comments.",
    tips: [
      "Ask simple and engaging questions.",
      "Use interactive polls and community discussions.",
      "Acknowledge comments naturally throughout your stream.",
      "Create a welcoming environment for new participants.",
      "Remember that silent viewers are valuable too.",
    ],
    relatedResources: [
      "The Silent Viewer Is Still a Viewer",
    ],
  },
  averageWatchTime: {
    title: "Average Watch Time",
    category: "Analytics & Growth",
    description:
      "The average amount of time viewers spend watching your Live. Improving retention gives viewers more opportunities to connect with you and your community.",
    tips: [
      "Keep conversations going even when chat is quiet.",
      "Give new viewers an immediate reason to stay.",
      "Use quick polls and interactive questions.",
      "Reduce extended periods of silence.",
      "Regularly explain what is happening on stream.",
    ],
    relatedResources: [
      "The Silent Viewer Is Still a Viewer",
    ],
  },
} satisfies Record<string, MetricEducation>;

export type EducationMetricKey = keyof typeof metricEducation;
