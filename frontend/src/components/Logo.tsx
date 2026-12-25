export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="32"
      height="32"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#F5F3EE" />
      <circle cx="32" cy="34" r="24" fill="#C7C6FA" opacity=".55" />
      <circle cx="50" cy="13" r="6" fill="#5E60E8" />
      <circle cx="13" cy="16" r="4" fill="#9B9CF6" />
      <path d="M18 24L23 22M46 24L41 22" fill="none" stroke="#5E60E8" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M18 31C18 24 23 20 29 21C31 16 38 16 41 20C48 19 51 24 50 30C55 32 54 40 48 42C45 47 38 48 34 44C29 48 22 45 21 41C16 40 14 35 18 31Z"
        fill="#FFFFFF"
        stroke="#5E60E8"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <ellipse cx="27" cy="32" rx="2.2" ry="3" fill="#272055" />
      <ellipse cx="41" cy="32" rx="2.2" ry="3" fill="#272055" />
      <circle cx="27.7" cy="31" r=".7" fill="#FFFFFF" />
      <circle cx="41.7" cy="31" r=".7" fill="#FFFFFF" />
      <path d="M29 38C31 41 36 41 39 38" fill="none" stroke="#272055" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="22" cy="37" r="2.2" fill="#F3A9BA" opacity=".85" />
      <circle cx="46" cy="37" r="2.2" fill="#F3A9BA" opacity=".85" />
    </svg>
  );
}
