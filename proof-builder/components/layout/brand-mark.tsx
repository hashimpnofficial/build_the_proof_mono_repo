/** Four overlapping brand tiles. Decorative: the product name is always written next to it or read from the link. */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="13" height="13" rx="4" fill="#3B82F6" />
      <rect x="18" y="2" width="13" height="13" rx="4" fill="#FBBF24" />
      <rect x="2" y="18" width="13" height="13" rx="4" fill="#10B981" />
      <rect x="18" y="18" width="13" height="13" rx="4" fill="#EF4444" />
    </svg>
  );
}
