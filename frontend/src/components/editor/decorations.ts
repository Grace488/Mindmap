import type { StickerKind, StickyColorKey } from '@/lib/storage';

export interface StickyTheme {
  key: StickyColorKey;
  label: string;
  bg: string;
  border: string;
  tape: string;
  text: string;
}

export const STICKY_COLORS: readonly StickyTheme[] = [
  {
    key: 'butter',
    label: 'Kuning mentega',
    bg: '#FEF3C7',
    border: '#F59E0B',
    tape: 'rgba(245, 158, 11, 0.35)',
    text: '#451A03',
  },
  {
    key: 'peach',
    label: 'Persik',
    bg: '#FFEDD5',
    border: '#F97316',
    tape: 'rgba(249, 115, 22, 0.32)',
    text: '#431407',
  },
  {
    key: 'blush',
    label: 'Merah muda',
    bg: '#FCE7F3',
    border: '#EC4899',
    tape: 'rgba(236, 72, 153, 0.28)',
    text: '#500724',
  },
  {
    key: 'mint',
    label: 'Hijau mint',
    bg: '#DCFCE7',
    border: '#22C55E',
    tape: 'rgba(34, 197, 94, 0.28)',
    text: '#052E16',
  },
  {
    key: 'sky',
    label: 'Biru langit',
    bg: '#E0F2FE',
    border: '#0EA5E9',
    tape: 'rgba(14, 165, 233, 0.28)',
    text: '#082F49',
  },
  {
    key: 'lavender',
    label: 'Lavender',
    bg: '#EDE9FE',
    border: '#7C3AED',
    tape: 'rgba(124, 58, 237, 0.28)',
    text: '#2E1065',
  },
] as const;

export function getStickyTheme(key: StickyColorKey): StickyTheme {
  return STICKY_COLORS.find((c) => c.key === key) ?? STICKY_COLORS[0]!;
}

export interface NodeColorOption {
  key: string;
  label: string;
  bg: string;
  bd: string;
  text: string;
}

export const NODE_CUSTOM_COLORS: readonly NodeColorOption[] = [
  { key: 'lavender', label: 'Lavender', bg: '#E4E4FD', bd: '#5E60E8', text: '#141414' },
  { key: 'sky', label: 'Biru langit', bg: '#E0F2FE', bd: '#0284C7', text: '#141414' },
  { key: 'mint', label: 'Hijau mint', bg: '#DCFCE7', bd: '#16A34A', text: '#141414' },
  { key: 'butter', label: 'Kuning mentega', bg: '#FEF3C7', bd: '#D97706', text: '#141414' },
  { key: 'peach', label: 'Persik', bg: '#FFEDD5', bd: '#EA580C', text: '#141414' },
  { key: 'blush', label: 'Merah muda', bg: '#FCE7F3', bd: '#DB2777', text: '#141414' },
  { key: 'ink', label: 'Hitam', bg: '#141414', bd: '#141414', text: '#F5F3EE' },
] as const;

export function getNodeCustomColor(key?: string): NodeColorOption | undefined {
  if (!key) return undefined;
  return NODE_CUSTOM_COLORS.find((c) => c.key === key);
}

export interface StickerMeta {
  kind: StickerKind;
  label: string;
  emoji: string;
  bg: string;
  border: string;
}

export const STICKER_OPTIONS: readonly StickerMeta[] = [
  { kind: 'star', label: 'Bintang', emoji: '⭐', bg: '#FEF9C3', border: '#EAB308' },
  { kind: 'sparkle', label: 'Kilau', emoji: '✨', bg: '#EDE9FE', border: '#7C3AED' },
  { kind: 'heart', label: 'Hati', emoji: '💖', bg: '#FCE7F3', border: '#EC4899' },
  { kind: 'lightbulb', label: 'Ide', emoji: '💡', bg: '#FEF3C7', border: '#F59E0B' },
  { kind: 'flag', label: 'Prioritas', emoji: '🚩', bg: '#FEE2E2', border: '#EF4444' },
  { kind: 'check', label: 'Selesai', emoji: '✅', bg: '#DCFCE7', border: '#22C55E' },
  { kind: 'pin', label: 'Pin', emoji: '📌', bg: '#FFEDD5', border: '#F97316' },
  { kind: 'trophy', label: 'Tujuan', emoji: '🏆', bg: '#E0F2FE', border: '#0EA5E9' },
] as const;

export function getStickerMeta(kind: StickerKind): StickerMeta {
  return STICKER_OPTIONS.find((s) => s.kind === kind) ?? STICKER_OPTIONS[0]!;
}
