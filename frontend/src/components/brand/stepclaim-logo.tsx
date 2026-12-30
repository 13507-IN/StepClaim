import React from 'react';

export type StepClaimLogoVariant = 'accent' | 'inverse' | 'teal';

interface StepClaimMarkProps {
  size?: number;
  className?: string;
  variant?: StepClaimLogoVariant;
}

const PALETTES: Record<StepClaimLogoVariant, { fill: string; cutout: string }> = {
  accent: { fill: '#dcfa79', cutout: '#101613' },
  inverse: { fill: '#19231b', cutout: '#dcfa79' },
  teal: { fill: '#2dd4bf', cutout: '#071011' },
};

/**
 * Geometric StepClaim emblem: a rounded pointy-top H3 hexagon enclosing
 * an isometric ascending S-stride territory route.
 */
export function StepClaimMark({
  size = 32,
  className = '',
  variant = 'accent',
}: StepClaimMarkProps) {
  const { fill, cutout } = PALETTES[variant];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18.3 3.05a3.4 3.4 0 0 1 3.4 0l12.12 7a3.4 3.4 0 0 1 1.7 2.94v14.02a3.4 3.4 0 0 1-1.7 2.94l-12.12 7a3.4 3.4 0 0 1-3.4 0l-12.12-7a3.4 3.4 0 0 1-1.7-2.94V12.99a3.4 3.4 0 0 1 1.7-2.94l12.12-7Z"
        fill={fill}
      />
      <path
        d="M20 9.0L28.8 14.08V17.95L20 12.87L15.6 15.41L28.8 23.03V25.92L20 31.0L11.2 25.92V22.05L20 27.13L24.4 24.59L11.2 16.97V14.08L20 9.0Z"
        fill={cutout}
      />
    </svg>
  );
}

interface StepClaimLogoProps {
  markSize?: number;
  className?: string;
  showWordmark?: boolean;
  variant?: StepClaimLogoVariant;
}

export function StepClaimLogo({
  markSize = 32,
  className = '',
  showWordmark = true,
  variant = 'accent',
}: StepClaimLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <StepClaimMark size={markSize} variant={variant} />
      {showWordmark && <span>StepClaim</span>}
    </span>
  );
}
