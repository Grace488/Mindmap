export const APP_LIMITS = {
  maxTitleLength: 100,
  maxTextLength: 8000,
  warnTextLength: 7200,
  maxNodeLabelLength: 120,
  maxNodeDescLength: 500,
  maxExpandInstructionLength: 200,
  maxTreeDepth: 4,
  maxNodesPerGeneration: 50,
} as const;

export const UI_CLASSES = {
  btnPrimary:
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full font-extrabold text-white bg-[#6B4FD8] hover:bg-[#5A3FC4] shadow-[0_6px_16px_-4px_rgba(107,79,216,0.45)] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none transition cursor-pointer',
  btnSecondary:
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full font-bold text-[#4C3BA8] bg-white border border-[#DDD6FE] hover:border-[#C4B5FD] hover:bg-[#F5F3FF] active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer',
  btnDanger:
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full font-bold text-white bg-red-600 hover:bg-red-700 active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer',
  card: 'bg-white border border-[#E4E0FB] rounded-3xl shadow-[0_2px_12px_-4px_rgba(30,27,75,0.08)]',
  input:
    'w-full min-h-[44px] px-4 py-2 rounded-2xl border border-[#DDD6FE] bg-white text-base font-semibold placeholder:text-[#9A93C9] focus:border-[#6B4FD8]',
} as const;
