
'use client';

import Link from 'next/link';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
}: AuthModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="creator-access-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
        className="relative w-full max-w-md rounded-[2.5rem] border border-white/10 bg-[#0F1623] p-10 shadow-2xl"
      >
        <div className="text-center">
          <h2
            id="creator-access-title"
            className="mb-3 text-3xl font-black uppercase italic tracking-tight text-white"
          >
            Creator Access
          </h2>

          <p className="mb-8 text-sm leading-relaxed text-white/60">
            Access your Peace Time Agency dashboard,
            analytics, coaching appointments and more
            through our secure Creator Portal.
          </p>

          <Link
            href="/creator/login"
            prefetch={false}
            onClick={onClose}
            autoFocus
            className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-primary px-6 py-4 text-sm font-black uppercase tracking-wider text-white transition-opacity hover:opacity-90"
          >
            Creator Login
          </Link>

          <p className="mt-6 text-xs leading-relaxed text-white/40">
            Need to activate your account? Contact your
            Peace Time Agency manager for an invitation.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="mt-6 w-full rounded-xl py-3 text-xs font-bold uppercase tracking-widest text-white/50 hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
