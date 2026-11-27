
import Link from "next/link";
import { Hero } from "@/components/layout/Hero";
import { Services } from "@/components/layout/Services";
import { OurCreators } from "@/components/layout/OurCreators";
import { GrowthPhases } from "@/components/layout/GrowthPhases";
import { FAQ } from "@/components/layout/FAQ";
import { Footer } from "@/components/layout/Footer";
import { MusicSpotlight } from "@/components/layout/MusicSpotlight";
import Testimonials from "@/components/Testimonials";
import WhosLiveNow from "@/components/WhosLiveNow";
import {
  getCreatorsFromDb,
  getSiteSettingsFromDb,
} from "@/lib/creators-db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  const creators = await getCreatorsFromDb();
  const settings = await getSiteSettingsFromDb();

  return (
    <main className="flex min-h-screen flex-col bg-background">

      {/* Music Certification Announcement */}
      <Link
        href="/music"
        className="group relative block overflow-hidden border-b border-violet-500/30 bg-gradient-to-r from-[#18102e] via-[#302052] to-[#102b38] px-4 pb-4 pt-5 text-center transition-all duration-300 hover:brightness-125"
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-2 lg:flex-row lg:gap-5">

          <div className="flex items-center justify-center gap-3">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 text-violet-300"
              aria-hidden="true"
            >
              <path d="M9 18V5l12-2v13" />
              <ellipse cx="6" cy="18" rx="3" ry="3" />
              <ellipse cx="18" cy="16" rx="3" ry="3" />
            </svg>

            <span className="text-sm font-bold tracking-wide text-violet-100 sm:text-base">
              Officially Certified TikTok Music Creator Network
            </span>
          </div>

          <span className="hidden h-5 w-px bg-white/20 lg:block" />

          <span className="text-sm text-violet-200">
            Musicians, your next stage starts here.
          </span>

          <span className="inline-flex items-center gap-2 text-sm font-bold text-cyan-300">
            Explore PTA Music
            <span className="transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </span>

        </div>
      </Link>

      <Hero settings={settings.hero} />

      <MusicSpotlight />

      <Services settings={settings.services} />

      <GrowthPhases settings={settings.growthPhases} />

      <WhosLiveNow
        settings={settings.liveSection}
        initialCreators={creators}
      />

      <OurCreators
        isMainPage={true}
        settings={settings.rosterSettings}
        initialCreators={creators}
      />

      <Testimonials settings={settings.testimonials} />

      <FAQ settings={settings.faqs} />

      <Footer settings={settings.footer} />

    </main>
  );
}
