import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface AnimatedVanguardBrandProps {
  mode?: 'obsidian' | 'blueprint';
  onModeChange?: (mode: 'obsidian' | 'blueprint') => void;
  replayLabel?: string;
}

/**
 * Choreographed vector brand reveal inspired by the official Vanguard motion reel:
 * 1) Git commit node & left #F05032 shield contour stroke-draw
 * 2) Right shield & center 'V' assembly + radial #F05032 shockwave pulse
 * 3) CAD cap-height / baseline drafting guide lines slicing across VANGUARD wordmark
 * 4) Sequential letter reveal + 45-degree PCB / Git branch schematic circuit traces
 */
export const AnimatedVanguardBrand: React.FC<AnimatedVanguardBrandProps> = ({
  mode = 'obsidian',
  onModeChange,
  replayLabel = 'Replay',
}) => {
  const [animKey, setAnimKey] = useState(0);

  const isDark = mode === 'obsidian';
  const primary = isDark ? '#F4F4F5' : '#18181B';
  const surface = isDark ? '#0D0F15' : '#F8F9FB';
  const traceColor = isDark ? '#232836' : '#E2E5EC';
  const glyphColor = isDark ? 'rgba(240, 80, 50, 0.34)' : 'rgba(240, 80, 50, 0.45)';
  const codeMuted = isDark ? 'rgba(156, 163, 175, 0.25)' : 'rgba(24, 24, 27, 0.24)';

  const letters: { key: string; delay: string; el: React.ReactNode }[] = [
    {
      key: 'V',
      delay: '0.78s',
      el: <polygon points="0,-62 17,-62 37,-16 57,-62 74,-62 45,0 29,0" fill={primary} />,
    },
    {
      key: 'A1',
      delay: '0.88s',
      el: <polygon points="111,-62 127,-62 156,0 139,0 119,-45 99,0 82,0" fill={primary} />,
    },
    {
      key: 'N',
      delay: '0.98s',
      el: (
        <polygon
          points="172,0 172,-62 187,-62 219,-21 219,-62 234,-62 234,0 219,0 187,-41 187,0"
          fill={primary}
        />
      ),
    },
    {
      key: 'G',
      delay: '1.08s',
      el: (
        <path
          d="M 288,-63 C 305,-63 317,-56 324,-45 L 310,-37 C 305,-44 298,-49 288,-49 C 274,-49 265,-39 265,-31 C 265,-22 274,-13 288,-13 C 299,-13 307,-18 310,-25 L 288,-25 L 288,-38 L 326,-38 L 326,-27 C 326,-9 310,1 288,1 C 265,1 249,-13 249,-31 C 249,-49 265,-63 288,-63 Z"
          fill={primary}
        />
      ),
    },
    {
      key: 'U',
      delay: '1.18s',
      el: (
        <path
          d="M 346,-62 L 362,-62 L 362,-26 C 362,-17 368,-13 377,-13 C 386,-13 392,-17 392,-26 L 392,-62 L 408,-62 L 408,-25 C 408,-8 395,1 377,1 C 359,1 346,-8 346,-25 Z"
          fill={primary}
        />
      ),
    },
    {
      key: 'A2',
      delay: '1.28s',
      el: <polygon points="455,-62 471,-62 500,0 483,0 463,-45 443,0 426,0" fill={primary} />,
    },
    {
      key: 'R',
      delay: '1.38s',
      el: (
        <path
          d="M 517,-62 L 549,-62 C 565,-62 575,-53 575,-40 C 575,-30 568,-23 558,-20 L 577,0 L 557,0 L 541,-18 L 533,-18 L 533,0 L 517,0 Z M 533,-49 L 533,-31 L 548,-31 C 555,-31 559,-35 559,-40 C 559,-45 555,-49 548,-49 Z"
          fill={primary}
        />
      ),
    },
    {
      key: 'D',
      delay: '1.48s',
      el: (
        <path
          d="M 594,-62 L 623,-62 C 644,-62 658,-49 658,-31 C 658,-13 644,0 623,0 L 594,0 Z M 610,-48 L 610,-14 L 622,-14 C 635,-14 642,-20 642,-31 C 642,-42 635,-48 622,-48 Z"
          fill={primary}
        />
      ),
    },
  ];

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border transition-colors duration-300 ${
        isDark
          ? 'border-[#222630] bg-[#0D0F15] shadow-[0_24px_80px_-24px_rgba(240,80,50,0.22)]'
          : 'border-zinc-200 bg-[#F8F9FB] shadow-xl'
      }`}
    >
      {/* Top Stage Controls */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
        {onModeChange ? (
          <div
            className={`inline-flex rounded-lg border p-0.5 text-[11px] font-medium ${
              isDark
                ? 'border-[#222630] bg-[#111318]/90 text-zinc-400'
                : 'border-zinc-300 bg-white/90 text-zinc-600'
            }`}
          >
            <button
              type="button"
              onClick={() => onModeChange('obsidian')}
              className={`rounded-md px-2 py-0.5 transition ${
                isDark ? 'bg-[#F05032] text-white' : 'hover:text-zinc-900'
              }`}
            >
              Obsidian
            </button>
            <button
              type="button"
              onClick={() => onModeChange('blueprint')}
              className={`rounded-md px-2 py-0.5 transition ${
                !isDark ? 'bg-[#18181B] text-white' : 'hover:text-zinc-200'
              }`}
            >
              Blueprint
            </button>
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setAnimKey((k) => k + 1)}
          aria-label={replayLabel}
          title={replayLabel}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
            isDark
              ? 'border-[#222630] bg-[#111318]/90 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100'
              : 'border-zinc-300 bg-white/90 text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>

      <svg
        key={animKey}
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1000 320"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Vanguard Animated Brand Blueprint"
      >
        <defs>
          <radialGradient id="vgGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F05032" stopOpacity={isDark ? '0.22' : '0.14'} />
            <stop offset="100%" stopColor="#F05032" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1000" height="320" fill={surface} />

        {/* Subtle Architectural Blueprint Grid & 45-deg Git/PCB Traces (from reference reel) */}
        <g stroke={traceColor} strokeWidth="1" fill="none">
          <line x1="0" y1="64" x2="1000" y2="64" strokeDasharray="3 6" />
          <line x1="0" y1="256" x2="1000" y2="256" strokeDasharray="3 6" />
          <line x1="166" y1="0" x2="166" y2="320" strokeDasharray="3 6" />
          <line x1="880" y1="0" x2="880" y2="320" strokeDasharray="3 6" />

          {/* Bottom-left PCB Git branch traces */}
          <path d="M 0 268 L 118 268 L 142 244 L 228 244" />
          <path d="M 0 288 L 88 288 L 108 308 L 185 308" />
          {/* Top-left trace */}
          <path d="M 38 42 L 154 42 L 176 64 L 270 64" />
          {/* Bottom-right PCB trace */}
          <path d="M 1000 264 L 845 264 L 820 238 L 710 238" />
          <path d="M 1000 72 L 890 72 L 866 48 L 778 48" />
        </g>

        {/* Animated Vermilion Signal Pulses along Circuit Paths */}
        <g
          stroke="#F05032"
          strokeWidth="1.5"
          fill="none"
          strokeDasharray="48 280"
          style={{ animation: 'vgCircuitFlow 3.6s linear infinite' }}
        >
          <path d="M 0 268 L 118 268 L 142 244 L 228 244" />
          <path d="M 1000 264 L 845 264 L 820 238 L 710 238" />
        </g>

        {/* Circuit Commit Nodes & Code Glyphs */}
        <circle cx="228" cy="244" r="3.5" fill="#F05032" opacity="0.85" />
        <circle cx="185" cy="308" r="2.5" fill={codeMuted} />
        <circle cx="270" cy="64" r="3" fill="#F05032" opacity="0.7" />
        <circle cx="710" cy="238" r="3.5" fill="#F05032" opacity="0.8" />
        <rect x="912" y="212" width="5" height="5" fill="#F05032" opacity="0.55" />
        <rect x="64" y="214" width="4" height="4" fill="#F05032" opacity="0.45" />

        <g fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="500">
          <text x="292" y="68" fill={glyphColor}>
            {'</>'}
          </text>
          <text x="246" y="250" fill={glyphColor}>
            {'</>'}
          </text>
          <text x="246" y="274" fill={codeMuted} fontSize="11">
            01 &amp;&amp; ||
          </text>
          <text x="648" y="242" fill={glyphColor}>
            {'</>'}
          </text>
          <text x="668" y="264" fill={codeMuted} fontSize="11">
            sha256(fp)
          </text>
          <text x="695" y="52" fill={codeMuted} fontSize="11">
            shell=False
          </text>
        </g>

        {/* Ambient Glow + Shockwave Pulse Ring behind Vanguard Shield */}
        <circle cx="166" cy="160" r="108" fill="url(#vgGlow)" />
        <circle
          cx="166"
          cy="160"
          r="76"
          stroke="#F05032"
          strokeWidth="2"
          fill="none"
          style={{
            transformOrigin: '166px 160px',
            opacity: 0,
            animation: 'vgPulseWave 1.15s cubic-bezier(0.16, 1, 0.3, 1) 0.55s forwards',
          }}
        />

        {/* VANGUARD SHIELD ICON (exact geometry translated to (76, 60)) */}
        <g id="vanguard-animated-icon" transform="translate(76, 60)">
          {/* Stroke Trace Contour (0.0s -> 0.7s) */}
          <path
            d="M 90 8 L 14 35 L 14 76 M 21 118 C 31 154, 57 177, 90 192 C 123 177, 149 154, 159 118 M 166 76 L 166 35 L 90 8"
            stroke="#F05032"
            strokeWidth="2"
            fill="none"
            strokeDasharray="600"
            style={{ animation: 'vgStrokeDraw 0.85s ease-out forwards' }}
          />

          {/* Left Vermilion Half + Git Commit Stem & Node */}
          <g
            style={{
              transformOrigin: '90px 100px',
              opacity: 0,
              animation: 'vgShieldFillLeft 0.55s cubic-bezier(0.16, 1, 0.3, 1) 0.18s forwards',
            }}
          >
            <polygon points="90,8 14,35 14,76 28,70 28,45 90,23" fill="#F05032" />
            <polygon points="49,64 10,88 10,100 49,124 49,108 26,94 49,80" fill="#F05032" />
            <path
              d="M 21 118 C 31 154, 57 177, 90 192 L 90 176 C 65 164, 44 146, 36 125 Z"
              fill="#F05032"
            />
            <rect x="86" y="18" width="8" height="46" fill="#F05032" />
            <circle cx="90" cy="72" r="10" stroke="#F05032" strokeWidth="6.5" fill={surface} />
            <polygon points="86,83 94,83 94,116 90,127 86,116" fill="#F05032" />
          </g>

          {/* Right Primary Half */}
          <g
            style={{
              transformOrigin: '90px 100px',
              opacity: 0,
              animation: 'vgShieldFillRight 0.55s cubic-bezier(0.16, 1, 0.3, 1) 0.34s forwards',
            }}
          >
            <polygon points="90,8 166,35 166,76 152,70 152,45 90,23" fill={primary} />
            <polygon points="131,64 170,88 170,100 131,124 131,108 154,94 131,80" fill={primary} />
            <path
              d="M 159 118 C 149 154, 123 177, 90 192 L 90 176 C 115 164, 136 146, 144 125 Z"
              fill={primary}
            />
          </g>

          {/* Center 'V' Monogram */}
          <g
            style={{
              transformOrigin: '90px 124px',
              opacity: 0,
              animation: 'vgCenterV 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.48s forwards',
            }}
          >
            <polygon points="53,89 71,89 90,136 109,89 127,89 98,158 82,158" fill={primary} />
          </g>
        </g>

        {/* CAD Construction Drafting Lines across Wordmark (matching frame_0087.jpg!) */}
        <g
          transform="translate(282, 192)"
          stroke="#F05032"
          strokeWidth="1"
          strokeDasharray="760"
          style={{
            opacity: 0,
            animation: 'vgDraftLine 1.45s cubic-bezier(0.16, 1, 0.3, 1) 0.65s forwards',
          }}
        >
          {/* Cap-height & baseline drafting rules */}
          <line x1="-24" y1="-62" x2="684" y2="-62" />
          <line x1="-24" y1="0" x2="684" y2="0" />
          {/* Vertical CAD alignment guides */}
          <line x1="172" y1="-88" x2="172" y2="26" />
          <line x1="234" y1="-88" x2="234" y2="26" />
          <line x1="517" y1="-84" x2="517" y2="22" />
          <line x1="658" y1="-84" x2="658" y2="22" />
        </g>

        {/* Sequential V A N G U A R D Wordmark Reveal */}
        <g id="vanguard-animated-wordmark" transform="translate(282, 192)">
          {letters.map((item) => (
            <g
              key={item.key}
              style={{
                opacity: 0,
                animation: `vgLetterReveal 0.48s cubic-bezier(0.16, 1, 0.3, 1) ${item.delay} forwards`,
              }}
            >
              {item.el}
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
};
