export const APP_LIMITS = {
  maxTitleLength: 100,
  maxTextLength: 8000,
  warnTextLength: 7200,
  shortTextThreshold: 40,
  maxNodeLabelLength: 120,
  maxNodeDescLength: 500,
  maxLinkLabelLength: 40,
  maxExpandInstructionLength: 200,
  maxTreeDepth: 4, // tingkat 1..4 (depth 0..3)
  maxNodesPerGeneration: 50,
  maxGenerateRetries: 3,
  maxExpandAttemptsPerNode: 5,
} as const;

export const UI_CLASSES = {
  btnPrimary:
    'mm-button-motion inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full font-semibold text-[#F5F3EE] bg-[#141414] hover:bg-[#2B2A27] active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer',
  btnSecondary:
    'mm-button-motion inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full font-semibold text-[#141414] bg-white/70 border border-[#D3CFC4] hover:bg-white active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer',
  btnDanger:
    'mm-button-motion inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full font-medium text-white bg-[#C2381F] hover:bg-[#A82E18] active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer',
  card: 'bg-white/70 backdrop-blur-sm border border-[#DAD6CC] rounded-[28px] shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_24px_48px_-30px_rgba(20,20,20,0.3)]',
  input:
    'w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CFCABD] bg-white/80 text-base placeholder:text-[#9B968B] focus:border-[#141414]',
} as const;
