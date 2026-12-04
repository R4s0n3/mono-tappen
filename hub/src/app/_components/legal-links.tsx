const LINKS = [
  { href: "https://tappen.app/terms", label: "Terms" },
  { href: "https://tappen.app/privacy", label: "Privacy" },
  { href: "https://tappen.app/support", label: "Support" },
] as const;

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap items-center gap-4 ${className}`}>
      {LINKS.map((link) => (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
