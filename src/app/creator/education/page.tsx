import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCreatorSession } from "@/lib/creator-auth";
import { listPublishedLessons } from "@/lib/education/db";
import {
  EDUCATION_CATEGORIES,
  type EducationLesson,
} from "@/lib/education/types";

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

export default async function CreatorEducationPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const session = await getCreatorSession();

  if (!session) {
    redirect("/creator/login");
  }

  const filters = await searchParams;

  const selectedCategory = EDUCATION_CATEGORIES.find(
    category => category === filters.category
  );

  const query = typeof filters.q === "string"
    ? filters.q.trim().slice(0, 150)
    : "";

  let lessons: EducationLesson[] = [];
  let loadError = false;

  try {
    lessons = await listPublishedLessons();
  } catch {
    loadError = true;
  }

  const visibleLessons = lessons
    .filter(lesson =>
      !selectedCategory || lesson.category === selectedCategory
    )
    .filter(lesson =>
      !query ||
      `${lesson.title} ${lesson.description} ${lesson.category}`
        .toLowerCase()
        .includes(query.toLowerCase())
    )
    .sort((a, b) => Number(b.featured) - Number(a.featured));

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
              <Link
                key={category.title}
                href={`/creator/education?category=${encodeURIComponent(category.title)}#resource-library`}
                prefetch={false}
                className={`rounded-xl border bg-[#11141d] p-5 transition hover:border-primary/50 ${
                  selectedCategory === category.title
                    ? "border-primary"
                    : "border-white/10"
                }`}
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
              </Link>
            ))}
          </div>
        </section>

        <section id="resource-library" className="mt-10 scroll-mt-32">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">
              Resource Library
            </h2>

            {(selectedCategory || query) && (
              <Link
                href="/creator/education#resource-library"
                prefetch={false}
                className="text-sm font-semibold text-primary"
              >
                Clear Filters
              </Link>
            )}
          </div>

          <form
            action="/creator/education#resource-library"
            method="get"
            className="mt-5 flex flex-wrap gap-3"
          >
            {selectedCategory && (
              <input
                type="hidden"
                name="category"
                value={selectedCategory}
              />
            )}

            <input
              type="search"
              name="q"
              aria-label="Search educational resources"
              defaultValue={query}
              maxLength={150}
              placeholder="Search educational resources..."
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#11141d] px-4 py-3 text-sm text-white outline-none focus:border-primary"
            />

            <button
              type="submit"
              className="rounded-xl bg-[#ff365e] px-6 py-3 text-sm font-bold text-white"
            >
              Search
            </button>
          </form>

          {loadError ? (
            <div className="mt-5 rounded-xl border border-white/10 bg-[#11141d] p-6 text-sm text-gray-400">
              The resource library is temporarily unavailable.
              Please try again later.
            </div>
          ) : (
            <>
              <p className="mt-5 text-sm text-gray-400">
                {visibleLessons.length} resources
                {selectedCategory ? ` in ${selectedCategory}` : ""}
              </p>

              {visibleLessons.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-white/10 bg-[#11141d] p-8 text-center">
                  <h3 className="text-lg font-bold">
                    {selectedCategory || query
                      ? "No matching resources"
                      : "Your learning journey starts here."}
                  </h3>

                  <p className="mt-3 text-sm text-gray-400">
                    {selectedCategory || query
                      ? "Try another category or search term."
                      : "Educational resources will appear here as they become available."}
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleLessons.map(lesson => (
                    <article
                      key={lesson.id}
                      className="flex flex-col rounded-2xl border border-white/10 bg-[#11141d] p-6"
                    >
                      <p className="text-xs font-bold text-primary">
                        {lesson.category}
                      </p>

                      {lesson.featured && (
                        <p className="mt-2 text-xs font-semibold text-amber-300">
                          Featured Resource
                        </p>
                      )}

                      <h3 className="mt-3 break-words text-xl font-bold">
                        {lesson.title}
                      </h3>

                      <p className="mt-3 break-words text-sm leading-relaxed text-gray-400">
                        {lesson.description}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2 text-xs text-gray-300">
                        {lesson.youtubeVideoId && (
                          <span className="rounded-md bg-white/5 px-2 py-1">
                            Video
                          </span>
                        )}
                        {lesson.content && (
                          <span className="rounded-md bg-white/5 px-2 py-1">
                            Article
                          </span>
                        )}
                        {lesson.discordUrl && (
                          <span className="rounded-md bg-white/5 px-2 py-1">
                            Discord Resource
                          </span>
                        )}
                      </div>

                      <p className="mb-5 mt-4 text-xs text-gray-400">
                        By {lesson.authorName}
                      </p>

                      <Link
                        href={`/creator/education/${lesson.id}`}
                        prefetch={false}
                        className="mt-auto rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-center text-sm font-bold text-primary transition hover:bg-primary/20"
                      >
                        View Lesson
                      </Link>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

      </div>
    </main>
  );
}
