// Amr's PG monogram, prepared from the supplied artwork: the blue-to-teal gradient is
// stripped, the white letterforms and gold accent are kept, and the mark sits on a dark
// navy tile so it stays legible on both the light and the dark chrome.
const BRAND_LOGO_SRC =
  'data:image/png;base64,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';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 30, className = '' }: BrandLogoProps) {
  return (
    <img
      src={BRAND_LOGO_SRC}
      alt="PortfolioGenie"
      width={size}
      height={size}
      decoding="async"
      className={className}
      style={{ width: size, height: size, objectFit: 'contain' }}
    />
  );
}
