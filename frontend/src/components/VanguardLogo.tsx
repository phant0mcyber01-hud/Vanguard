import React from 'react';

interface VanguardLogoProps {
  className?: string;
  variant?: 'dark' | 'light';
  iconOnly?: boolean;
}

/**
 * Official VANGUARD Brand Logo using the exact supplied logo artwork untouched.
 */
export const VanguardLogo: React.FC<VanguardLogoProps> = ({
  className = 'h-8 w-auto',
  variant = 'dark',
  iconOnly = false,
}) => {
  const textColor = variant === 'dark' ? '#F4F4F5' : '#18181B';

  if (iconOnly) {
    return (
      <img
        src="./vanguard-logo.png"
        alt="Vanguard"
        draggable={false}
        className={className}
        style={{ objectFit: 'contain', display: 'block', borderRadius: '22%' }}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src="./vanguard-logo.png"
        alt="Vanguard"
        draggable={false}
        className="h-full w-auto shrink-0"
        style={{ objectFit: 'contain', display: 'block', borderRadius: '22%' }}
      />
      <span
        className="font-sans font-bold tracking-[0.14em]"
        style={{
          color: textColor,
          fontSize: '1.1em',
          lineHeight: 1,
        }}
      >
        VANGUARD
      </span>
    </span>
  );
};
