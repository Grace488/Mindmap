export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 14 14" width="26" height="26" className={className} aria-hidden="true">
      <rect x="0" y="5" width="4" height="4" fill="#141414" />
      <rect x="10" y="0" width="4" height="4" fill="#5E60E8" />
      <rect x="10" y="10" width="4" height="4" fill="#9B9CF6" />
      <path d="M4 7H7V2H10M7 7V12H10" fill="none" stroke="#141414" strokeWidth="1" />
    </svg>
  );
}
