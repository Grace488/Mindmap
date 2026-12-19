'use client';

import { useId } from 'react';
import { useTr } from '@/components/LangProvider';

export function Mascot({ className = '' }: { className?: string }) {
  const tr = useTr();
  const uid = useId().replace(/:/g, '');
  const id = (name: string) => `${name}-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1240 1240"
      role="img"
      aria-label={tr('Mindi, maskot MindMap AI')}
      className={`h-auto select-none ${className}`}
    >
      <defs>
        <linearGradient
          id={id('cloudFill')}
          gradientUnits="userSpaceOnUse"
          x1="260"
          y1="0"
          x2="1020"
          y2="0"
        >
          <stop offset="0" stopColor="#DCD3FA" />
          <stop offset=".38" stopColor="#FFFFFF" />
          <stop offset=".62" stopColor="#F6F4FF" />
          <stop offset="1" stopColor="#A9CCF8" />
        </linearGradient>
        <linearGradient
          id={id('cloudLine')}
          gradientUnits="userSpaceOnUse"
          x1="260"
          y1="0"
          x2="1020"
          y2="0"
        >
          <stop offset="0" stopColor="#6A58E6" />
          <stop offset=".6" stopColor="#5B54E0" />
          <stop offset="1" stopColor="#4B7BF2" />
        </linearGradient>
        <linearGradient
          id={id('ring')}
          gradientUnits="userSpaceOnUse"
          x1="210"
          y1="0"
          x2="1020"
          y2="0"
        >
          <stop offset="0" stopColor="#8FA3F7" />
          <stop offset="1" stopColor="#6F8CF5" />
        </linearGradient>
        <radialGradient id={id('ballP')} cx=".35" cy=".3" r=".85">
          <stop offset="0" stopColor="#D2C4FB" />
          <stop offset="1" stopColor="#8B6FE8" />
        </radialGradient>
        <radialGradient id={id('ballB')} cx=".35" cy=".3" r=".85">
          <stop offset="0" stopColor="#D4F0FE" />
          <stop offset="1" stopColor="#63B2F8" />
        </radialGradient>
        <linearGradient id={id('body')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8F88F7" />
          <stop offset="1" stopColor="#6A60E8" />
        </linearGradient>
        <linearGradient id={id('tablet')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8E86F8" />
          <stop offset="1" stopColor="#6F65EC" />
        </linearGradient>
        <linearGradient id={id('foot')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EAE6FC" />
        </linearGradient>
      </defs>

      {/* bayangan */}
      <ellipse cx="625" cy="1090" rx="252" ry="32" fill="#D9D3F7" />

      {/* cincin orbit */}
      <ellipse
        cx="615"
        cy="480"
        rx="398"
        ry="293"
        fill="none"
        stroke={`url(#${id('ring')})`}
        strokeWidth="8"
      />

      {/* bola node */}
      <g strokeWidth="9">
        <circle cx="593" cy="210" r="72" fill={`url(#${id('ballP')})`} stroke="#5B54E0" />
        <circle cx="270" cy="385" r="68" fill={`url(#${id('ballP')})`} stroke="#5B54E0" />
        <circle cx="216" cy="605" r="52" fill={`url(#${id('ballB')})`} stroke="#3B7BF0" />
        <circle cx="1030" cy="498" r="55" fill={`url(#${id('ballB')})`} stroke="#3B7BF0" />
      </g>
      <g fill="#fff" opacity=".85">
        <ellipse cx="605" cy="186" rx="16" ry="10" transform="rotate(-30 605 186)" />
        <ellipse cx="282" cy="347" rx="14" ry="9" transform="rotate(-30 282 347)" />
        <ellipse cx="204" cy="580" rx="13" ry="8" transform="rotate(-30 204 580)" />
        <ellipse cx="1042" cy="472" rx="13" ry="8" transform="rotate(-30 1042 472)" />
      </g>

      {/* kaki */}
      <g stroke="#5B54E0" strokeWidth="9" strokeLinejoin="round">
        <path
          d="M488 985 Q470 1060 520 1092 Q585 1110 608 1062 L612 1000 Z"
          fill={`url(#${id('foot')})`}
        />
        <path
          d="M652 1000 L660 1062 Q690 1108 750 1090 Q800 1060 772 985 Z"
          fill={`url(#${id('foot')})`}
        />
      </g>

      {/* badan */}
      <path
        d="M470 840 Q425 880 436 940 Q445 1000 500 1012 L612 1016 L648 1016 L760 1012 Q820 995 824 930 Q826 872 780 836 Z"
        fill={`url(#${id('body')})`}
        stroke="#5B54E0"
        strokeWidth="9"
        strokeLinejoin="round"
      />

      {/* bump biru atas (di belakang awan) */}
      <circle cx="742" cy="385" r="122" fill="#C3E5FD" stroke="#3F7BF2" strokeWidth="9" />
      <path
        d="M690 300 Q735 262 790 290"
        fill="none"
        stroke="#fff"
        strokeWidth="9"
        strokeLinecap="round"
        opacity=".8"
      />

      {/* awan: garis luar (stroke) */}
      <g fill={`url(#${id('cloudLine')})`} stroke={`url(#${id('cloudLine')})`} strokeWidth="18">
        <circle cx="520" cy="440" r="150" />
        <circle cx="680" cy="520" r="165" />
        <circle cx="380" cy="565" r="118" />
        <circle cx="352" cy="700" r="92" />
        <circle cx="500" cy="705" r="100" />
        <circle cx="620" cy="700" r="100" />
        <circle cx="800" cy="715" r="105" />
        <circle cx="905" cy="530" r="100" />
        <circle cx="905" cy="700" r="128" />
        <circle cx="780" cy="470" r="110" />
        <circle cx="830" cy="610" r="110" />
      </g>
      {/* awan: isi */}
      <g fill={`url(#${id('cloudFill')})`}>
        <circle cx="520" cy="440" r="150" />
        <circle cx="680" cy="520" r="165" />
        <circle cx="380" cy="565" r="118" />
        <circle cx="352" cy="700" r="92" />
        <circle cx="500" cy="705" r="100" />
        <circle cx="620" cy="700" r="100" />
        <circle cx="800" cy="715" r="105" />
        <circle cx="905" cy="530" r="100" />
        <circle cx="905" cy="700" r="128" />
        <circle cx="780" cy="470" r="110" />
        <circle cx="830" cy="610" r="110" />
      </g>
      {/* bayangan dalam lembut */}
      <path d="M338 640 Q420 790 600 770 Q420 740 338 640Z" fill="#D8D0F8" opacity=".6" />
      <path
        d="M430 540 Q440 470 500 455"
        fill="none"
        stroke="#D5CCF6"
        strokeWidth="10"
        strokeLinecap="round"
        opacity=".8"
      />

      {/* wajah */}
      <ellipse cx="510" cy="617" rx="36" ry="52" fill="#272055" />
      <ellipse cx="757" cy="617" rx="36" ry="52" fill="#272055" />
      <circle cx="523" cy="594" r="10" fill="#fff" />
      <circle cx="748" cy="594" r="10" fill="#fff" />
      <ellipse cx="427" cy="682" rx="44" ry="30" fill="#FBC3D0" />
      <ellipse cx="833" cy="682" rx="44" ry="30" fill="#FBC3D0" />
      <path d="M584 622 H681 Q684 690 632 703 Q580 690 584 622Z" fill="#7A2B5B" />
      <path d="M598 668 Q632 646 668 668 Q656 700 632 703 Q608 697 598 668Z" fill="#FF7A93" />

      {/* tablet + tangan */}
      <g transform="rotate(2 634 888)">
        <rect
          x="505"
          y="790"
          width="258"
          height="196"
          rx="30"
          fill={`url(#${id('tablet')})`}
          stroke="#5B54E0"
          strokeWidth="9"
        />
        <rect x="520" y="802" width="228" height="26" rx="13" fill="#fff" opacity=".18" />
        <path
          d="M601 915 L620 872 L641 905 L664 872 L684 913"
          fill="none"
          stroke="#fff"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g fill="#fff">
          <circle cx="601" cy="915" r="11" />
          <circle cx="641" cy="905" r="11" />
          <circle cx="684" cy="913" r="11" />
        </g>
      </g>
      <g fill="#fff" stroke="#5B54E0" strokeWidth="9" strokeLinejoin="round">
        <path d="M470 880 Q450 905 462 935 Q480 962 530 955 Q572 940 570 905 Q560 872 520 870 Q490 866 470 880Z" />
        <path d="M720 890 Q708 925 722 945 Q745 965 790 955 Q815 935 810 900 Q795 868 760 872 Q735 874 720 890Z" />
      </g>

      {/* tanda seru kecil */}
      <g fill="#6B5CF0">
        <path d="M928 206 L972 221 Q978 225 975 232 L939 295 Q931 303 920 298 Q910 292 913 282Z" />
        <path d="M1020 254 Q1030 252 1040 262 L1050 276 Q1054 284 1046 290 L982 328 Q972 332 967 322 Q965 316 970 311Z" />
      </g>
    </svg>
  );
}
