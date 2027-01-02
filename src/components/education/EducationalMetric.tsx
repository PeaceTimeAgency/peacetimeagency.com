import {
  metricEducation,
  type EducationMetricKey,
} from "@/lib/education/metrics";

type Props = {
  metric: EducationMetricKey;
  label: string;
  value: string;
};

export default function EducationalMetric({
  metric,
  label,
  value,
}: Props) {
  const education = metricEducation[metric];

  return (
    <details className="group min-w-0 rounded-xl border border-white/10 bg-[#0d0f14] transition-colors open:border-[#ff365e]/50">
      <summary className="cursor-pointer list-none rounded-xl p-5 transition hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff365e] [&::-webkit-details-marker]:hidden">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-wider text-gray-400">
            {label}
          </p>
          <span className="text-[#ff365e]" aria-hidden="true">
            &#9432;
          </span>
        </div>

        <p className="mt-3 text-2xl font-black">
          {value}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[#ff365e]">
          <span>Understand this metric</span>
          <span
            aria-hidden="true"
            className="transition-transform group-open:rotate-180"
          >
            &#9662;
          </span>
        </div>
      </summary>

      <div className="space-y-4 border-t border-white/10 p-5">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#ff365e]">
          Peace Time Education Center
        </p>

        <h3 className="text-lg font-bold">
          {education.title}
        </h3>

        <p className="text-sm leading-relaxed text-gray-300">
          {education.description}
        </p>

        <div className="border-t border-white/10 pt-4">
          <h4 className="text-sm font-bold">
            How to improve
          </h4>

          <ul className="mt-3 space-y-3">
            {education.tips.map((tip) => (
              <li key={tip} className="flex gap-2 text-sm text-gray-300">
                <span className="text-[#ff365e]" aria-hidden="true">
                  &#10003;
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {education.relatedResources.length > 0 && (
          <div className="border-t border-white/10 pt-4">
            <h4 className="text-sm font-bold">
              Related education
            </h4>

            {education.relatedResources.map((resource) => (
              <div
                key={resource}
                className="mt-3 rounded-lg border border-white/10 bg-white/5 p-3"
              >
                <p className="text-sm font-semibold">
                  {resource}
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Planned Education Center resource
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
