export function BrandLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className="shrink-0 rounded-lg"
    >
      <rect width="128" height="128" rx="28" fill="var(--accent)" />
      <rect x="24" y="34" width="36" height="54" rx="5" fill="#ffffff" />
      <rect x="68" y="34" width="36" height="54" rx="5" fill="#ffffff" />
      <rect x="62" y="38" width="4" height="46" rx="2" fill="rgba(255,255,255,0.65)" />
      <rect x="31" y="48" width="22" height="4" rx="2" fill="var(--accent)" />
      <rect x="31" y="60" width="18" height="4" rx="2" fill="var(--accent)" opacity="0.6" />
      <rect x="31" y="72" width="14" height="4" rx="2" fill="var(--accent)" opacity="0.35" />
      <rect x="75" y="48" width="22" height="4" rx="2" fill="var(--accent)" />
      <rect x="75" y="60" width="18" height="4" rx="2" fill="var(--accent)" opacity="0.6" />
      <rect x="75" y="72" width="14" height="4" rx="2" fill="var(--accent)" opacity="0.35" />
      <rect x="20" y="92" width="88" height="6" rx="3" fill="#ffffff" opacity="0.9" />
    </svg>
  );
}
