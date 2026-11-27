
import Link from "next/link";

export const metadata = {
  title: "PTA Music | Certified TikTok Music Creator Network",
  description:
    "Amplify your talent with Peace Time Agency. Artist development, music creator recognition, performance coaching and audience growth for TikTok musicians.",
};

const benefits = [
  {
    icon: "♫",
    title: "Artist Development",
    description:
      "Develop your identity as an artist while learning how to build an engaging live music experience.",
  },
  {
    icon: "↗",
    title: "Audience Growth",
    description:
      "Understand how TikTok discovery works and turn casual listeners into returning fans.",
  },
  {
    icon: "◉",
    title: "Technical Support",
    description:
      "Get guidance on microphones, audio mixing, lighting, streaming software and performance setups.",
  },
  {
    icon: "✦",
    title: "Music Creator Recognition",
    description:
      "Understand TikTok's music creator qualifications and receive guidance toward earning recognition.",
  },
  {
    icon: "◎",
    title: "Personalized Analytics",
    description:
      "Understand your performance, audience engagement and opportunities for continued growth.",
  },
  {
    icon: "★",
    title: "Music Opportunities",
    description:
      "Stay informed about eligible music campaigns, educational programs and artist development opportunities.",
  },
];

const artists = [
  "Vocalists",
  "Instrumentalists",
  "DJs",
  "Singer-Songwriters",
  "Music Producers",
  "Karaoke Performers",
];

const journey = [
  {
    number: "01",
    title: "Discover",
    description:
      "We get to know your music, experience, goals and artistic identity.",
  },
  {
    number: "02",
    title: "Develop",
    description:
      "Improve your performance, production quality, branding and consistency.",
  },
  {
    number: "03",
    title: "Grow",
    description:
      "Build meaningful connections with listeners and work toward music creator recognition.",
  },
  {
    number: "04",
    title: "Breakthrough",
    description:
      "Explore eligible music programs, collaborations and new opportunities.",
  },
];

export default function MusicPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#0c0c14] text-white">

      {/* Music Hero */}
      <section className="relative isolate overflow-hidden px-6 pb-24 pt-24 sm:pt-32">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -left-40 top-0 h-[500px] w-[500px] rounded-full bg-violet-600/20 blur-[140px]" />
          <div className="absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-cyan-500/15 blur-[140px]" />
        </div>

        <div className="mx-auto max-w-6xl text-center">

          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400" />
            Officially Certified TikTok Music Creator Network
          </div>

          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.4em] text-zinc-400">
            Peace Time Agency Presents
          </p>

          <h1 className="text-6xl font-black tracking-tighter sm:text-8xl lg:text-9xl">
            PTA{" "}
            <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
              MUSIC.
            </span>
          </h1>

          {/* Audio Waveform */}
          <div
            aria-hidden="true"
            className="mx-auto my-10 flex h-24 max-w-2xl items-center justify-center gap-1 overflow-hidden"
          >
            {Array.from({ length: 49 }, (_, i) => (
              <div
                key={i}
                className="w-1 shrink-0 rounded-full bg-gradient-to-t from-violet-600 to-cyan-300 sm:w-2"
                style={{
                  height: `${8 + Math.abs(Math.sin(i * 1.4) * Math.cos(i * 0.13)) * 88}px`,
                  opacity: 0.4 + Math.abs(Math.sin(i)) * 0.6,
                }}
              />
            ))}
          </div>

          <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">
            Your talent. Your stage. Your future.
          </h2>

          <p className="mx-auto mt-6 max-w-3xl text-lg leading-relaxed text-zinc-300">
            You bring the music. We help you build the audience.
            Peace Time Agency is dedicated to helping musicians
            develop their talent, find their community and grow
            through live music on TikTok.
          </p>

          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link
              href="/apply"
              className="rounded-lg bg-violet-600 px-8 py-4 font-bold transition hover:bg-violet-500"
            >
              Join PTA Music →
            </Link>

            <a
              href="#music-badge"
              className="rounded-lg border border-white/20 px-8 py-4 font-semibold transition hover:bg-white/10"
            >
              Discover the Music Badge
            </a>
          </div>
        </div>
      </section>

      {/* Introduction */}
      <section className="border-y border-white/10 bg-white/[0.02] px-6 py-20">
        <div className="mx-auto max-w-4xl text-center">

          <p className="text-sm font-bold uppercase tracking-widest text-violet-400">
            More Than a Creator Network
          </p>

          <h2 className="mt-4 text-3xl font-bold sm:text-5xl">
            Being talented is only the beginning.
          </h2>

          <p className="mt-6 text-lg leading-relaxed text-zinc-300">
            Being a talented musician and being a successful content
            creator are two different things. Our mission is to bridge
            that gap.
          </p>

          <p className="mt-4 text-lg leading-relaxed text-zinc-400">
            We help musicians navigate the digital landscape without
            losing their artistic identity. Whether you perform for
            five people or five thousand, your music deserves
            the opportunity to be discovered.
          </p>
        </div>
      </section>

      {/* Benefits */}
      <section className="mx-auto max-w-7xl px-6 py-24">

        <div className="mb-12 text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-violet-400">
            The PTA Music Advantage
          </p>

          <h2 className="mt-4 text-4xl font-bold">
            Built around your growth.
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((benefit) => (
            <article
              key={benefit.title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 transition hover:border-violet-500/50 hover:bg-violet-500/5"
            >
              <div className="mb-5 text-4xl text-violet-400">
                {benefit.icon}
              </div>

              <h3 className="text-xl font-bold">
                {benefit.title}
              </h3>

              <p className="mt-3 leading-relaxed text-zinc-400">
                {benefit.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Music Badge */}
      <section
        id="music-badge"
        className="scroll-mt-24 border-y border-violet-500/20 bg-[#14101f] px-6 py-24"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">

          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-violet-400">
              Music Creator Recognition
            </p>

            <h2 className="mt-4 text-4xl font-bold sm:text-5xl">
              What is the TikTok Music Badge?
            </h2>

            <p className="mt-6 text-lg leading-relaxed text-zinc-300">
              TikTok's music creator recognition system is designed
              to identify creators who consistently produce
              qualifying live music content.
            </p>

            <p className="mt-4 leading-relaxed text-zinc-400">
              Earning music creator recognition can help eligible
              artists connect with music-focused development
              programs, campaigns and opportunities within
              TikTok's music ecosystem.
            </p>

            <p className="mt-4 leading-relaxed text-zinc-400">
              As a certified Music Creator Network, Peace Time
              Agency helps musicians understand these qualifications
              and develop the skills needed to work toward them.
            </p>
          </div>

          <div className="rounded-3xl border border-violet-400/20 bg-black/20 p-10 text-center">

            <div
              aria-hidden="true"
              className="mx-auto flex h-32 w-32 items-center justify-center rounded-full border border-violet-400/40 bg-violet-500/15 text-7xl text-violet-300 shadow-[0_0_60px_rgba(139,92,246,0.2)]"
            >
              ♫
            </div>

            <h3 className="mt-8 text-2xl font-bold">
              Be recognized for your music.
            </h3>

            <p className="mt-4 text-zinc-400">
              Consistency. Performance. Community.
            </p>

            <p className="mt-6 text-sm text-zinc-500">
              Illustrative music icon. Recognition and program
              eligibility are determined by TikTok.
            </p>
          </div>
        </div>
      </section>

      {/* Music Lab */}
      <section className="relative overflow-hidden px-6 py-24">

        <div className="mx-auto max-w-6xl rounded-3xl border border-violet-500/20 bg-gradient-to-br from-violet-950/50 to-cyan-950/20 p-8 sm:p-16">

          <p className="text-sm font-bold uppercase tracking-[0.2em] text-cyan-400">
            Artist Development
          </p>

          <h2 className="mt-4 text-5xl font-black">
            Music Lab.
          </h2>

          <h3 className="mt-4 text-2xl font-semibold">
            Develop your craft. Build your future.
          </h3>

          <p className="mt-6 max-w-3xl text-lg leading-relaxed text-zinc-300">
            Music Lab is part of TikTok's music creator development
            ecosystem. It provides eligible musicians with
            opportunities to learn, improve and develop their
            presence through live music.
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {[
              "Music-focused education",
              "Performance development",
              "Audience engagement strategies",
              "Creator resources",
              "Music campaign guidance",
              "Artist growth opportunities",
            ].map((item) => (
              <div
                key={item}
                className="rounded-xl border border-white/10 bg-black/20 p-5"
              >
                <span className="mr-3 text-cyan-400">✓</span>
                {item}
              </div>
            ))}
          </div>

          <p className="mt-8 text-sm text-zinc-400">
            Program participation and availability are subject
            to TikTok's eligibility requirements.
          </p>
        </div>
      </section>

      {/* Who Can Join */}
      <section className="border-y border-white/10 bg-white/[0.02] px-6 py-20">

        <div className="mx-auto max-w-6xl text-center">

          <p className="text-sm font-bold uppercase tracking-widest text-violet-400">
            Find Your Stage
          </p>

          <h2 className="mt-4 text-4xl font-bold">
            Music comes in many forms.
          </h2>

          <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-400">
            You don't need a record deal, a professional studio
            or thousands of followers to start building
            your future in music.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3">
            {artists.map((artist) => (
              <div
                key={artist}
                className="rounded-xl border border-white/10 bg-[#0c0c14] px-4 py-8 transition hover:border-violet-400/50"
              >
                <span className="mb-3 block text-3xl text-violet-400">
                  ♫
                </span>

                <h3 className="font-bold sm:text-lg">
                  {artist}
                </h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Growth Journey */}
      <section className="mx-auto max-w-7xl px-6 py-24">

        <div className="mb-12 text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-violet-400">
            Your Artist Journey
          </p>

          <h2 className="mt-4 text-4xl font-bold">
            Every breakthrough starts somewhere.
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {journey.map((step) => (
            <article
              key={step.number}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-7"
            >
              <p className="text-5xl font-black text-violet-400/40">
                {step.number}
              </p>

              <h3 className="mt-5 text-2xl font-bold">
                {step.title}
              </h3>

              <p className="mt-3 leading-relaxed text-zinc-400">
                {step.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Final Application */}
      <section className="border-t border-violet-500/20 bg-gradient-to-b from-violet-950/40 to-[#0c0c14] px-6 py-24 text-center">

        <div className="mx-auto max-w-4xl">

          <p className="text-sm font-bold uppercase tracking-[0.3em] text-violet-400">
            Your Next Chapter
          </p>

          <h2 className="mt-5 text-5xl font-black sm:text-7xl">
            Amplify your talent.
          </h2>

          <p className="mt-6 text-xl text-zinc-300">
            Build your audience. Find your community.
            Create something worth listening to.
          </p>

          <Link
            href="/apply"
            className="mt-10 inline-flex rounded-lg bg-violet-600 px-10 py-5 text-lg font-bold transition hover:bg-violet-500"
          >
            Apply to PTA Music →
          </Link>

          <div className="mt-10">
            <Link
              href="/"
              className="text-sm text-zinc-400 transition hover:text-white"
            >
              ← Return to Peace Time Agency
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 px-6 py-8 text-center text-sm text-zinc-500">
        <p className="font-semibold text-zinc-300">
          PTA MUSIC | Peace Time Agency
        </p>

        <p className="mt-2">
          Officially Certified TikTok Music Creator Network
        </p>

        <p className="mt-4">
          © {new Date().getFullYear()} Peace Time Agency
        </p>
      </footer>

    </main>
  );
}

