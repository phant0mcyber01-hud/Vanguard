import React from 'react';

interface VanguardLogoProps {
  className?: string;
  variant?: 'dark' | 'light';
  iconOnly?: boolean;
}

/**
 * Official VANGUARD Brand Logo rendered from exact brand vector geometry.
 * Palette: accent #F05032, primary #18181B (adapted to #F4F4F5 on dark surfaces).
 */
export const VanguardLogo: React.FC<VanguardLogoProps> = ({
  className = 'h-8 w-auto',
  variant = 'dark',
  iconOnly = false,
}) => {
  const primary = variant === 'dark' ? '#F4F4F5' : '#18181B';
  const nodeFill = variant === 'dark' ? '#111318' : '#FFFFFF';
  const accent = '#F05032';

  if (iconOnly) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 180 200"
        fill="none"
        className={className}
        aria-label="Vanguard"
      >
        <g id="vanguard-icon">
          <polygon points="90,8 14,35 14,76 28,70 28,45 90,23" fill={accent} />
          <polygon points="49,64 10,88 10,100 49,124 49,108 26,94 49,80" fill={accent} />
          <path d="M 21 118 C 31 154, 57 177, 90 192 L 90 176 C 65 164, 44 146, 36 125 Z" fill={accent} />
          <rect x="86" y="18" width="8" height="46" fill={accent} />
          <circle cx="90" cy="72" r="10" stroke={accent} strokeWidth="6.5" fill={nodeFill} />
          <polygon points="86,83 94,83 94,116 90,127 86,116" fill={accent} />
          <polygon points="90,8 166,35 166,76 152,70 152,45 90,23" fill={primary} />
          <polygon points="131,64 170,88 170,100 131,124 131,108 154,94 131,80" fill={primary} />
          <path d="M 159 118 C 149 154, 123 177, 90 192 L 90 176 C 115 164, 136 146, 144 125 Z" fill={primary} />
          <polygon points="53,89 71,89 90,136 109,89 127,89 98,158 82,158" fill={primary} />
        </g>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 920 240"
      fill="none"
      className={className}
      aria-label="Vanguard"
    >
      <g id="vanguard-icon" transform="translate(36, 20)">
        <polygon points="90,8 14,35 14,76 28,70 28,45 90,23" fill={accent} />
        <polygon points="49,64 10,88 10,100 49,124 49,108 26,94 49,80" fill={accent} />
        <path d="M 21 118 C 31 154, 57 177, 90 192 L 90 176 C 65 164, 44 146, 36 125 Z" fill={accent} />
        <rect x="86" y="18" width="8" height="46" fill={accent} />
        <circle cx="90" cy="72" r="10" stroke={accent} strokeWidth="6.5" fill={nodeFill} />
        <polygon points="86,83 94,83 94,116 90,127 86,116" fill={accent} />
        <polygon points="90,8 166,35 166,76 152,70 152,45 90,23" fill={primary} />
        <polygon points="131,64 170,88 170,100 131,124 131,108 154,94 131,80" fill={primary} />
        <path d="M 159 118 C 149 154, 123 177, 90 192 L 90 176 C 115 164, 136 146, 144 125 Z" fill={primary} />
        <polygon points="53,89 71,89 90,136 109,89 127,89 98,158 82,158" fill={primary} />
      </g>
      <g id="vanguard-wordmark" transform="translate(242, 152)">
        <polygon points="0,-62 17,-62 37,-16 57,-62 74,-62 45,0 29,0" fill={primary} />
        <polygon points="111,-62 127,-62 156,0 139,0 119,-45 99,0 82,0" fill={primary} />
        <polygon points="172,0 172,-62 187,-62 219,-21 219,-62 234,-62 234,0 219,0 187,-41 187,0" fill={primary} />
        <path
          d="M 288,-63 C 305,-63 317,-56 324,-45 L 310,-37 C 305,-44 298,-49 288,-49 C 274,-49 265,-39 265,-31 C 265,-22 274,-13 288,-13 C 299,-13 307,-18 310,-25 L 288,-25 L 288,-38 L 326,-38 L 326,-27 C 326,-9 310,1 288,1 C 265,1 249,-13 249,-31 C 249,-49 265,-63 288,-63 Z"
          fill={primary}
        />
        <path
          d="M 346,-62 L 362,-62 L 362,-26 C 362,-17 368,-13 377,-13 C 386,-13 392,-17 392,-26 L 392,-62 L 408,-62 L 408,-25 C 408,-8 395,1 377,1 C 359,1 346,-8 346,-25 Z"
          fill={primary}
        />
        <polygon points="455,-62 471,-62 500,0 483,0 463,-45 443,0 426,0" fill={primary} />
        <path
          d="M 517,-62 L 549,-62 C 565,-62 575,-53 575,-40 C 575,-30 568,-23 558,-20 L 577,0 L 557,0 L 541,-18 L 533,-18 L 533,0 L 517,0 Z M 533,-49 L 533,-31 L 548,-31 C 555,-31 559,-35 559,-40 C 559,-45 555,-49 548,-49 Z"
          fill={primary}
        />
        <path
          d="M 594,-62 L 623,-62 C 644,-62 658,-49 658,-31 C 658,-13 644,0 623,0 L 594,0 Z M 610,-48 L 610,-14 L 622,-14 C 635,-14 642,-20 642,-31 C 642,-42 635,-48 622,-48 Z"
          fill={primary}
        />
      </g>
    </svg>
  );
};
