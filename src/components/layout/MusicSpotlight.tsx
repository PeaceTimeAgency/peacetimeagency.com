
import Link from "next/link";

export function MusicSpotlight() {
  return (
    <section className="relative isolate overflow-hidden bg-[#0c0c14] py-12 text-white sm:py-16">
      {/* Background lighting */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-cyan-500/15 blur-[120px]" />
      </div>

      <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 lg:grid-cols-2 lg:px-8">

        {/* Music introduction */}
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-4 py-2 text-xs font-semibold tracking-wider text-violet-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400" />
            CERTIFIED MUSIC CREATOR NETWORK
          </div>

          <p className="mb-2 text-sm font-bold uppercase tracking-[0.3em] text-violet-400">
            Introducing PTA Music
          </p>

          <h2 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            Your talent deserves
            <span className="block bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
              a bigger stage.
            </span>
          </h2>

          <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-300">
            Peace Time Agency is officially certified as a TikTok Music
            Creator Network. Discover how we help musicians develop their
            talent, grow their audience and unlock new opportunities
            through live music.
          </p>

          <p className="mt-3 text-sm text-zinc-400">
            Singers. Instrumentalists. DJs. Independent artists.
            Your next chapter starts here.
          </p>

          <Link
            href="/music"
            className="mt-7 inline-flex items-center gap-3 rounded-lg bg-violet-600 px-7 py-4 font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-lg hover:shadow-violet-500/25"
          >
            Explore PTA Music
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        {/* Music visual */}
        <div
          aria-hidden="true"
          className="relative flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] p-8"
        >
          <div className="mb-8 flex h-24 items-center justify-center gap-1.5">
            {Array.from({ length: 31 }, (_, i) => (
              <div
                key={i}
                className="w-1.5 rounded-full bg-gradient-to-t from-violet-600 to-cyan-300 sm:w-2"
                style={{
                  height: `${15 + Math.abs(Math.sin(i * 1.4) * Math.cos(i * 0.16)) * 80}px`,
                  opacity: 0.5 + Math.abs(Math.sin(i)) * 0.5,
                }}
              />
            ))}
          </div>

          <div className="text-center">
            <p className="text-5xl font-black tracking-tight sm:text-6xl">
              PTA<span className="text-violet-400"> MUSIC.</span>
            </p>

            <p className="mt-3 text-xs uppercase tracking-[0.25em] text-zinc-400">
              A division of Peace Time Agency
            </p>

            <p className="mt-5 font-medium text-zinc-200">
              Amplify your talent.
            </p>
          </div>
        </div>

      </div>
    </section>
  );
}

