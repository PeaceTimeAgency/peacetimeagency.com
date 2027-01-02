import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCreatorSession } from "@/lib/creator-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Education Center | Peace Time Agency",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const categories = [
  {
    title: "Analytics & Growth",
    description: "Understand your numbers and turn analytics into strategy.",
    number: "01",
  },
  {
    title: "Community & Engagement",
    description: "Build meaningful connections and a loyal community.",
    number: "02",
  },
  {
    title: "Streaming & Technology",
    description: "Explore stream setups, OBS, TikTok Studio and more.",
    number: "03",
  },
  {
    title: "Monetization",
    description: "Develop sustainable monetization strategies.",
    number: "04",
  },
  {
    title: "Music Creators",
    description: "Develop your performance and grow your music community.",
    number: "05",
  },
  {
    title: "Safety & Guidelines",
    description: "Understand platform expectations and protect your account.",
    number: "06",
  },
  {
    title: "Content Creation",
    description: "Discover content ideas, branding and creative strategies.",
    number: "07",
  },
  {
    title: "Getting Started",
    description: "Build a strong foundation for your creator journey.",
    number: "08",
  },
];

export default async function CreatorEducationPage() {
  const session = await getCreatorSession();

  if (!session) {
    redirect("/creator/login");
  }

  return (
    <main className="min-h-screen bg-[#08090e] px-4 pb-20 pt-36 text-white sm:px-6">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/creator/dashboard"
          prefetch={false}
          className="text-sm text-gray-400 transition-colors hover:text-white"
        >
          &larr; Back to Creator Dashboard
        </Link>

        <header className="mb-8 mt-6">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#ff365e]">
            Peace Time Agency | Creator Development
          </p>

          <h1 className="text-3xl font-black sm:text-5xl">
            Education Center
          </h1>

          <p className="mt-3 max-w-2xl leading-relaxed text-gray-400">
            Your exclusive resource for becoming a stronger,
            more confident and successful creator.
          </p>
        </header>

        <section className="mb-10 rounded-2xl border border-[#ff365e]/20 bg-gradient-to-br from-[#ff365e]/10 to-[#11141d] p-6 sm:p-8">
          <p className="mb-3 text-xs font-bold uppercase tracking-widest text-[#ff365e]">
            Invest in Yourself
          </p>

          <h2 className="text-2xl font-black sm:text-3xl">
            Learn. Improve. Grow.
          </h2>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-300">
            Every successful creator starts somewhere.
            Develop your skills, understand your audience
            and turn knowledge into meaningful progress.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold">
            Educational Categories
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            Explore the areas that matter most to your growth.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((category) => (
              <article
                key={category.title}
                className="rounded-xl border border-white/10 bg-[#11141d] p-5"
              >
                <p className="text-xs font-bold tracking-widest text-[#ff365e]">
                  {category.number}
                </p>

                <h3 className="mt-3 text-lg font-bold">
                  {category.title}
                </h3>

                <p className="mt-2 text-sm leading-relaxed text-gray-400">
                  {category.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">
            Resource Library
          </h2>

          <div className="mt-5 rounded-2xl border border-dashed border-white/10 bg-[#11141d] p-8 text-center">
            <h3 className="text-lg font-bold">
              Your learning journey starts here.
            </h3>

            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-gray-400">
              Educational videos, articles and creator
              development resources will appear here
              as they become available.
            </p>
          </div>
        </section>

      </div>
    </main>
  );
}
