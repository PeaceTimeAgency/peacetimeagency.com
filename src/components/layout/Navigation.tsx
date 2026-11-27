'use client';

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { useState, useEffect } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { AuthModal } from "@/components/auth/AuthModal";
import { getSession, signOutAction } from "@/app/actions/auth";
import { Creator } from "@/lib/creators";

const NAV_LINKS = [
  { name: "PTA Music", href: "/music" },
  { name: "Creators", href: "/creators" },
  { name: "Education Center", href: "/education" },
  { name: "News", href: "/news" },
  { name: "Recruiters", href: "/recruiters" },
  { name: "FAQ", href: "/#faq" },
];

function MusicIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18V5l12-2v13" />
      <ellipse cx="6" cy="18" rx="3" ry="3" />
      <ellipse cx="18" cy="16" rx="3" ry="3" />
    </svg>
  );
}

export function Navigation() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [session, setSession] = useState<Creator | null>(null);

  const pathname = usePathname();
  const router = useRouter();
  const isCardForm = pathname === "/cardform";

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    handler();
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);

  useEffect(() => {
    async function fetchSession() {
      const user = await getSession();
      setSession(user);
    }
    fetchSession();
  }, [pathname]);

  const handleSignOut = async () => {
    await signOutAction();
    setSession(null);
    setMobileMenuOpen(false);
    router.refresh();
    router.push('/creators');
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? "bg-[#01020A]/85 backdrop-blur-md border-b border-white/[0.08] shadow-[0_4px_24px_rgba(0,0,0,0.5)]"
            : "bg-[#01020A]/20 backdrop-blur-[2px] border-b border-transparent"
        }`}
      >
        <div className="mx-auto flex h-[68px] max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">

          {/* Logo */}
          {!isCardForm ? (
            <div className="flex shrink-0 items-center gap-4">
              <Link href="/" className="flex items-center group">
                <span
                  className="whitespace-nowrap text-xl sm:text-2xl font-black tracking-tighter font-display"
                  style={{
                    textShadow: '0 0 1px rgba(0,0,0,0.8)'
                  }}
                >
                  <span style={{ color: '#FFFFFF' }}>
                    Peace Time
                  </span>
                  <span className="text-primary"> Agency</span>
                </span>
              </Link>

              {session && (
                <div className="hidden 2xl:flex items-center gap-2 pl-4 border-l border-white/10">
                  <Link href="/creator-portal">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-white/70 hover:text-white hover:bg-white/5 font-bold"
                    >
                      Creator Portal
                    </Button>
                  </Link>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleSignOut}
                    className="text-white/40 hover:text-red-400 hover:bg-red-400/5 font-bold"
                  >
                    Sign Out
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1" />
          )}

          {/* Desktop Navigation */}
          {!isCardForm && (
            <nav
              className={`hidden items-center gap-1 ${
                session ? "2xl:flex" : "xl:flex"
              }`}
            >
              {NAV_LINKS.map((link) =>
                link.href === "/music" ? (
                  <Link
                    key={link.name}
                    href={link.href}
                    aria-current={pathname === "/music" ? "page" : undefined}
                    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-bold transition-all duration-300 ${
                      pathname === "/music"
                        ? "border-violet-400/60 bg-violet-500/25 text-violet-200"
                        : "border-violet-500/30 bg-violet-500/10 text-violet-300 hover:border-violet-400/60 hover:bg-violet-500/20"
                    }`}
                  >
                    <MusicIcon />
                    PTA Music
                  </Link>
                ) : (
                  <Link
                    key={link.name}
                    href={link.href}
                    className="whitespace-nowrap px-3 py-2 text-sm font-semibold rounded-lg hover:bg-white/[0.08] transition-all duration-200"
                    style={{
                      color: '#FFFFFF',
                      textShadow: '0 0 10px rgba(255,255,255,0.1)'
                    }}
                  >
                    {link.name}
                  </Link>
                )
              )}
            </nav>
          )}

          {/* Right Side Controls */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">

            <ThemeToggle />

            {!isCardForm && (
              <>
                {/* Visible Music Shortcut on Mobile */}
                <Link
                  href="/music"
                  aria-label="Explore PTA Music"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 text-violet-300 hover:bg-violet-500/20 ${
                    session ? "2xl:hidden" : "xl:hidden"
                  }`}
                >
                  <MusicIcon />
                  <span className="hidden sm:inline text-xs font-bold">
                    Music
                  </span>
                </Link>

                {session && (
                  <div className="hidden 2xl:flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/10">
                    <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" />
                    <span className="max-w-[80px] truncate text-[10px] font-bold text-white/60 tracking-wider uppercase">
                      {session.handle}
                    </span>
                  </div>
                )}

                <Link
                  href="https://www.tiktok.com/t/ZMBaXxSD2/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={session ? "hidden 2xl:block" : "hidden xl:block"}
                >
                  <Button
                    size="sm"
                    className="rounded-lg px-5 h-9 font-semibold text-sm bg-primary hover:bg-primary-dark text-white transition-all duration-200 hover:shadow-neon-primary"
                  >
                    Join the Roster
                  </Button>
                </Link>

                {/* Mobile Menu Button */}
                <button
                  type="button"
                  aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-navigation"
                  className={`p-2 text-white/70 hover:text-white transition-colors rounded-lg hover:bg-white/[0.04] ${
                    session ? "2xl:hidden" : "xl:hidden"
                  }`}
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                >
                  {mobileMenuOpen ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="4" x2="20" y1="6" y2="6" />
                      <line x1="4" x2="20" y1="12" y2="12" />
                      <line x1="4" x2="20" y1="18" y2="18" />
                    </svg>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Navigation */}
        <AnimatePresence>
          {!isCardForm && mobileMenuOpen && (
            <motion.div
              id="mobile-navigation"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`overflow-hidden bg-[#0F1623]/95 backdrop-blur-xl border-b border-white/[0.06] ${
                session ? "2xl:hidden" : "xl:hidden"
              }`}
            >
              <nav className="flex max-h-[calc(100dvh-68px)] flex-col overflow-y-auto px-4 py-4 gap-2">

                {NAV_LINKS.map((link) =>
                  link.href === "/music" ? (
                    <Link
                      key={link.name}
                      href={link.href}
                      aria-current={pathname === "/music" ? "page" : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                      className="mb-2 flex items-center gap-4 rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/15 to-cyan-500/5 px-4 py-4 transition hover:bg-violet-500/20"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                        <MusicIcon />
                      </div>

                      <div className="flex-1">
                        <p className="font-bold text-violet-200">
                          PTA Music
                        </p>
                        <p className="mt-1 text-xs text-violet-300/70">
                          Certified Music Creator Network
                        </p>
                      </div>

                      <span className="text-violet-300">→</span>
                    </Link>
                  ) : (
                    <Link
                      key={link.name}
                      href={link.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="px-4 py-3 text-sm font-bold rounded-lg hover:bg-white/[0.08] transition-all duration-200"
                      style={{ color: '#FFFFFF' }}
                    >
                      {link.name}
                    </Link>
                  )
                )}

                {session && (
                  <div className="border-t border-white/10 pt-3">
                    <Link
                      href="/creator-portal"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block rounded-lg px-4 py-3 text-sm font-bold text-white"
                    >
                      Creator Portal
                    </Link>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full rounded-lg px-4 py-3 text-left text-sm font-bold text-red-400"
                    >
                      Sign Out
                    </button>
                  </div>
                )}

                <div className="pt-2 pb-1 border-t border-white/[0.06] mt-2">
                  <Link
                    href="https://www.tiktok.com/t/ZMBaXxSD2/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Button className="w-full rounded-lg h-10 font-semibold text-sm bg-primary hover:bg-primary-dark text-white transition-all duration-200">
                      Join the Roster
                    </Button>
                  </Link>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </>
  );
}
