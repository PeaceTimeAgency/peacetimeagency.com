export type MetricEducation = {
  title: string;
  category: string;
  description: string;
  tips: string[];
  relatedResources: string[];
};

export const metricEducation = {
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
