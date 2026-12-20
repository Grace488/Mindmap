'use client';

import React from 'react';
import type { StickerKind } from '@/lib/storage';

interface CrayonStickerProps {
  kind: StickerKind;
  size?: number;
  className?: string;
}

/**
 * Koleksi stiker inline SVG bergaya crayon / doodle tangan.
 * Menggunakan stroke bulat tebal dan garis sedikit organik agar terasa hangat & gemes.
 */
export function CrayonSticker({ kind, size = 40, className = '' }: CrayonStickerProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 64 64',
    fill: 'none',
    className,
    'aria-hidden': true as const,
  };

  switch (kind) {
    case 'star':
      return (
        <svg {...common}>
          {/* Crayon fill slightly offset for hand-colored feel */}
          <path
            d="M32 7.5C33.8 14.5 36.2 21 38.4 23.2C41.8 24.4 49 25 55.2 25.8C50.6 31.2 46 35.8 43.2 38.6C44.2 44.5 45.8 50.8 47.2 56.5C41.2 53.2 36 50.2 32 47.6C27.5 50.2 22.2 53.6 16.5 56.4C17.8 50.2 19.6 44.4 20.6 38.6C16.8 34.8 12.2 30.8 8.6 26C15.2 25 21.8 24.4 25.8 23.2C27.8 19.4 29.8 13.4 32 7.5Z"
            fill="#FFE066"
            stroke="#D97706"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M28 19L30.5 14M20 31L26 30"
            stroke="#FFF8C5"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Cute face */}
          <circle cx="27" cy="34" r="2" fill="#78350F" />
          <circle cx="37" cy="34" r="2" fill="#78350F" />
          <circle cx="23.5" cy="38" r="2.2" fill="#F9A8D4" opacity="0.8" />
          <circle cx="40.5" cy="38" r="2.2" fill="#F9A8D4" opacity="0.8" />
          <path
            d="M29.5 38.5Q32 41 34.5 38.5"
            stroke="#78350F"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sparkle':
      return (
        <svg {...common}>
          <path
            d="M26 10C27.6 20 31 24.5 41 26C31 27.6 27.6 32 26 42C24.4 32 21 27.6 11 26C21 24.5 24.4 20 26 10Z"
            fill="#C4B5FD"
            stroke="#6D28D9"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M46 28C47 33.5 49 35.5 54.5 36.5C49 37.5 47 39.5 46 45C45 39.5 43 37.5 37.5 36.5C43 35.5 45 33.5 46 28Z"
            fill="#FDE047"
            stroke="#CA8A04"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M42 12C42.5 14.5 43.5 15.5 46 16C43.5 16.5 42.5 17.5 42 20C41.5 17.5 40.5 16.5 38 16C40.5 15.5 41.5 14.5 42 12Z"
            fill="#FBCFE8"
            stroke="#DB2777"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17" cy="48" r="2.6" fill="#F9A8D4" />
        </svg>
      );

    case 'heart':
      return (
        <svg {...common}>
          <path
            d="M32 52C32 52 11 39 11 23.5C11 16.2 16.6 11 23.2 11C27.2 11 30.4 13 32 15.8C33.6 13 36.8 11 40.8 11C47.4 11 53 16.2 53 23.5C53 39 32 52 32 52Z"
            fill="#F9A8D4"
            stroke="#DB2777"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 19.5C18 21.5 17.8 24 18.6 26.2"
            stroke="#FCE7F3"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="27" cy="29.5" r="2" fill="#831843" />
          <circle cx="37" cy="29.5" r="2" fill="#831843" />
          <path
            d="M29.5 33.5Q32 36 34.5 33.5"
            stroke="#831843"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'lightbulb':
      return (
        <svg {...common}>
          {/* Rays */}
          <path
            d="M32 5.5V9.5M14 13L17 16M50 13L47 16M9 28H13M51 28H55"
            stroke="#D97706"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Bulb */}
          <path
            d="M23 41C18.5 37.5 16 32.5 16 27C16 18.4 23 12 32 12C41 12 48 18.4 48 27C48 32.5 45.5 37.5 41 41L39.5 45.5H24.5L23 41Z"
            fill="#FEF08A"
            stroke="#CA8A04"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Base */}
          <path
            d="M25 49.5H39M27 54.5H37"
            stroke="#92400E"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M27.5 29.5C27.5 26 29.5 24 32 24C34.5 24 36.5 26 36.5 29.5"
            stroke="#D97706"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M23 20C21.5 22 21 24.2 21.3 26.5"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'flag':
      return (
        <svg {...common}>
          <path
            d="M17 55V10"
            stroke="#78350F"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M18 12C26 11 33 16 41 15C46 14.5 49 13 51 12.5V31.5C47 33 43 34.5 38 33.5C31 32 25 28 18 30V12Z"
            fill="#FCA5A5"
            stroke="#DC2626"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 18.5C29 18 33 20.5 38 20.5"
            stroke="#FEE2E2"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="17" cy="9" r="3" fill="#FDE047" stroke="#CA8A04" strokeWidth="2.2" />
        </svg>
      );

    case 'check':
      return (
        <svg {...common}>
          <path
            d="M32 9C44.8 9 54 18.2 54 31.2C54 44.5 44.2 55 31.8 55C18.8 55 10 44.8 10 31.8C10 18.6 19.2 9 32 9Z"
            fill="#BBF7D0"
            stroke="#16A34A"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M21 32.5L28.5 40L44 23.5"
            stroke="#14532D"
            strokeWidth="4.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="20" r="2.2" fill="#FFFFFF" opacity="0.9" />
        </svg>
      );

    case 'pin':
      return (
        <svg {...common}>
          <path
            d="M32 39V55"
            stroke="#78350F"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M21 15C21 11.5 25.5 9.5 32 9.5C38.5 9.5 43 11.5 43 15L40 28L47 34C47.5 36.5 45.5 38.5 42 39H22C18.5 38.5 16.5 36.5 17 34L24 28L21 15Z"
            fill="#FDBA74"
            stroke="#EA580C"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M26 16C26 14 29 13 33 13"
            stroke="#FFEDD5"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'trophy':
      return (
        <svg {...common}>
          {/* Handles */}
          <path
            d="M19 16H12.5C12.5 24 16 28.5 21 29.5M45 16H51.5C51.5 24 48 28.5 43 29.5"
            stroke="#D97706"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Cup */}
          <path
            d="M19 12H45V24C45 32.5 39.5 38 32 38C24.5 38 19 32.5 19 24V12Z"
            fill="#FDE047"
            stroke="#CA8A04"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Stem & base */}
          <path
            d="M32 38V47M22 52.5H42M24 47.5H40"
            stroke="#92400E"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          {/* Mini star shine */}
          <path
            d="M32 19L33.6 22.4L37.2 22.8L34.5 25.2L35.2 28.8L32 27L28.8 28.8L29.5 25.2L26.8 22.8L30.4 22.4L32 19Z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
}
