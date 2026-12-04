import React from 'react';
import { CREATURE_SPECIES, ELEMENT_COLORS } from '../data/creatures';

interface CreaturePortraitProps {
  speciesKey: string;
  size?: number;
  className?: string;
}

export const CreaturePortrait: React.FC<CreaturePortraitProps> = ({
  speciesKey,
  size = 64,
  className = '',
}) => {
  const sp = CREATURE_SPECIES[speciesKey] ?? CREATURE_SPECIES.sparkit;
  const { primary, secondary, accent, eye } = sp.palette;
  const elHex = ELEMENT_COLORS[sp.elements[0]]?.hex ?? accent;
  const uid = `cp_${sp.key}_${size}`;

  const renderAnimeEyes = (lx: number, rx: number, cy: number, r = 3.6) => (
    <g>
      {[lx, rx].map((cx, i) => (
        <g key={i}>
          <ellipse cx={cx} cy={cy} rx={r * 1.15} ry={r * 1.3} fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
          <ellipse cx={cx} cy={cy + 0.4} rx={r * 0.78} ry={r * 0.96} fill={eye} />
          <ellipse cx={cx} cy={cy + 0.6} rx={r * 0.42} ry={r * 0.56} fill="#090D16" />
          <circle cx={cx - r * 0.35} cy={cy - r * 0.35} r={r * 0.34} fill="#FFFFFF" />
          <circle cx={cx + r * 0.3} cy={cy + r * 0.45} r={r * 0.16} fill="#FFFFFF" />
        </g>
      ))}
    </g>
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      className={className}
      role="img"
      aria-label={sp.name}
    >
      <defs>
        <radialGradient id={`${uid}_bg`} cx="45%" cy="35%" r="65%">
          <stop offset="0%" stopColor={secondary} stopOpacity="0.65" />
          <stop offset="70%" stopColor={elHex} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.28" />
        </radialGradient>
        <linearGradient id={`${uid}_body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor={secondary} />
        </linearGradient>
      </defs>

      <circle cx="40" cy="40" r="36" fill={`url(#${uid}_bg)`} stroke={elHex} strokeWidth="2.4" />

      {sp.bodyShape === 'avian' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M10 38 Q22 14 38 34 L42 34 Q58 14 70 38 Q56 50 40 45 Q24 50 10 38Z" fill={secondary} />
          <path d="M26 48 C26 34 32 22 40 22 C48 22 54 34 54 48 C54 60 48 66 40 66 C32 66 26 60 26 48Z" fill={`url(#${uid}_body)`} />
          <path d="M36 16 Q40 8 46 18 Q40 22 36 16Z" fill={accent} />
          <path d="M37 37 Q40 44 43 37 Z" fill={accent} />
          {renderAnimeEyes(33, 47, 32, 3.2)}
        </g>
      )}

      {sp.bodyShape === 'quadruped' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M23 12 Q31 20 30 30 Q21 28 23 12Z" fill={accent} />
          <path d="M57 12 Q49 20 50 30 Q59 28 57 12Z" fill={accent} />
          <ellipse cx="40" cy="54" rx="18" ry="13" fill={`url(#${uid}_body)`} />
          <path d="M31 44 Q40 52 49 44 Q46 58 40 60 Q34 58 31 44Z" fill={secondary} />
          <path d="M25 34 C25 22 55 22 55 34 C55 44 48 48 40 48 C32 48 25 44 25 34Z" fill={primary} />
          <ellipse cx="40" cy="40" rx="2.5" ry="1.6" fill="#0F172A" stroke="none" />
          {renderAnimeEyes(33, 47, 33, 3.3)}
        </g>
      )}

      {sp.bodyShape === 'serpent' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M18 59 Q28 42 42 54 Q58 66 64 42" fill="none" stroke={primary} strokeWidth="11" strokeLinecap="round" />
          <path d="M24 21 Q30 24 31 31 Q22 30 24 21Z" fill={accent} />
          <path d="M54 21 Q48 24 47 31 Q56 30 54 21Z" fill={accent} />
          <path d="M26 32 C26 20 52 20 52 32 C52 42 46 46 39 46 C32 46 26 42 26 32Z" fill={`url(#${uid}_body)`} />
          {renderAnimeEyes(33, 45, 32, 3.1)}
        </g>
      )}

      {sp.bodyShape === 'armored' && (
        <g stroke="#0F172A" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M18 36 C18 20 62 20 62 36 C62 54 52 62 40 62 C28 62 18 54 18 36Z" fill={`url(#${uid}_body)`} />
          <path d="M22 42 L58 42 L54 54 L26 54 Z" fill={accent} />
          <path d="M27 33 C27 25 53 25 53 33 C53 41 47 45 40 45 C33 45 27 41 27 33Z" fill={secondary} />
          {renderAnimeEyes(34, 46, 34, 3.1)}
        </g>
      )}

      {sp.bodyShape === 'floating' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <ellipse cx="40" cy="40" rx="27" ry="8.5" fill="none" stroke={accent} strokeWidth="3.2" transform="rotate(-18 40 40)" />
          <path d="M40 16 C52 22 57 34 54 46 C51 57 45 63 40 64 C35 63 29 57 26 46 C23 34 28 22 40 16Z" fill={`url(#${uid}_body)`} />
          {renderAnimeEyes(34, 46, 38, 3.4)}
        </g>
      )}

      {sp.bodyShape === 'drake' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M10 22 Q24 26 32 40 Q20 48 18 54 Q16 38 10 22Z" fill={accent} />
          <path d="M70 22 Q56 26 48 40 Q60 48 62 54 Q64 38 70 22Z" fill={accent} />
          <ellipse cx="40" cy="50" rx="14" ry="16" fill={`url(#${uid}_body)`} />
          <path d="M28 20 Q23 10 34 18 Z" fill={secondary} />
          <path d="M52 20 Q57 10 46 18 Z" fill={secondary} />
          <path d="M27 30 C27 19 53 19 53 30 C53 40 47 43 40 43 C33 43 27 40 27 30Z" fill={primary} />
          {renderAnimeEyes(34, 46, 30, 3.2)}
        </g>
      )}

      {sp.bodyShape === 'flora' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M40 26 Q22 10 20 26 Q30 32 40 26Z" fill={accent} />
          <path d="M40 26 Q58 10 60 26 Q50 32 40 26Z" fill={secondary} />
          <path d="M22 46 C22 31 58 31 58 46 C58 60 49 65 40 65 C31 65 22 60 22 46Z" fill={`url(#${uid}_body)`} />
          {renderAnimeEyes(33, 47, 45, 3.4)}
        </g>
      )}

      {sp.bodyShape === 'biped' && (
        <g stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round">
          <ellipse cx="40" cy="54" rx="13" ry="14" fill={`url(#${uid}_body)`} />
          <ellipse cx="40" cy="54" rx="8" ry="10" fill={secondary} />
          <path d="M35 20 Q40 9 45 20 Z" fill={accent} />
          <path d="M27 31 C27 20 53 20 53 31 C53 41 47 44 40 44 C33 44 27 41 27 31Z" fill={primary} />
          {renderAnimeEyes(35, 45, 31, 3.2)}
        </g>
      )}
    </svg>
  );
};
