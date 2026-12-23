import type { FlatMindMapNode, MapType, MindMapEdge } from '@/types/mindmap';

const PENDING_DRAFT_KEY = 'mindmap:pending-new-draft';
const BACKUP_PREFIX = 'mindmap:editor-backup:';
const PREVIEW_PREFIX = 'mindmap:project-preview:';
const GUEST_SAVE_ACK_KEY = 'mindmap:guest-save-ack';
const DECORATIONS_PREFIX = 'mindmap:decorations:';

export type StickyColorKey = 'butter' | 'peach' | 'blush' | 'mint' | 'sky' | 'lavender';
export type StickerKind =
  | 'star'
  | 'sparkle'
  | 'heart'
  | 'lightbulb'
  | 'flag'
  | 'check'
  | 'pin'
  | 'trophy';

export interface StickyNoteItem {
  id: string;
  text: string;
  color: StickyColorKey;
  position: { x: number; y: number };
  rotation: number;
}

export interface StickerItem {
  id: string;
  kind: StickerKind;
  position: { x: number; y: number };
  scale: number;
}

export type CanvasBgTheme = 'dots' | 'grid' | 'lines' | 'plain';
export type WashiPattern = 'polka' | 'stripe' | 'check' | 'lavender';

export interface FreeLabelItem {
  id: string;
  text: string;
  color: string;
  scale: number;
  position: { x: number; y: number };
}

export interface SectionFrameItem {
  id: string;
  title: string;
  color: StickyColorKey;
  position: { x: number; y: number };
  width: number;
  height: number;
}

export interface WashiTapeItem {
  id: string;
  pattern: WashiPattern;
  position: { x: number; y: number };
  rotation: number;
  width: number;
}

export interface DrawingStroke {
  id: string;
  color: string;
  width: number;
  opacity: number;
  points: { x: number; y: number }[];
}

export interface EditorDecorations {
  stickies: StickyNoteItem[];
  stickers: StickerItem[];
  nodeColors: Record<string, string>;
  bgTheme: CanvasBgTheme;
  labels: FreeLabelItem[];
  sections: SectionFrameItem[];
  tapes: WashiTapeItem[];
  drawings: DrawingStroke[];
}

const EMPTY_DECORATIONS: EditorDecorations = {
  stickies: [],
  stickers: [],
  nodeColors: {},
  bgTheme: 'dots',
  labels: [],
  sections: [],
  tapes: [],
  drawings: [],
};

function normalizeFreeLabel(value: unknown): FreeLabelItem | null {
  if (!value || typeof value !== 'object') return null;
  const label = value as Record<string, unknown>;
  const position = label.position;
  if (
    typeof label.id !== 'string' ||
    typeof label.text !== 'string' ||
    typeof label.color !== 'string' ||
    !position ||
    typeof position !== 'object' ||
    !('x' in position) ||
    !('y' in position) ||
    typeof position.x !== 'number' ||
    typeof position.y !== 'number' ||
    !Number.isFinite(position.x) ||
    !Number.isFinite(position.y)
  ) {
    return null;
  }

  const legacyScale =
    label.size === 'sm' ? 0.5 : label.size === 'md' ? 0.6 : 1;
  const scale =
    typeof label.scale === 'number' && Number.isFinite(label.scale)
      ? Math.min(2.5, Math.max(0.5, label.scale))
      : legacyScale;

  return {
    id: label.id,
    text: label.text,
    color: label.color,
    scale,
    position: { x: position.x, y: position.y },
  };
}

export function saveEditorDecorations(projectKey: string, data: EditorDecorations): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${DECORATIONS_PREFIX}${projectKey}`, JSON.stringify(data));
  } catch {
    // Abaikan jika storage penuh
  }
}

export function loadEditorDecorations(projectKey: string): EditorDecorations {
  if (typeof window === 'undefined') return EMPTY_DECORATIONS;
  try {
    const raw = localStorage.getItem(`${DECORATIONS_PREFIX}${projectKey}`);
    if (!raw) return EMPTY_DECORATIONS;
    const parsed = JSON.parse(raw) as Partial<EditorDecorations>;
    return {
      stickies: Array.isArray(parsed.stickies) ? parsed.stickies : [],
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      nodeColors:
        parsed.nodeColors && typeof parsed.nodeColors === 'object' ? parsed.nodeColors : {},
      bgTheme:
        parsed.bgTheme === 'grid' ||
        parsed.bgTheme === 'lines' ||
        parsed.bgTheme === 'plain' ||
        parsed.bgTheme === 'dots'
          ? parsed.bgTheme
          : 'dots',
      labels: Array.isArray(parsed.labels)
        ? parsed.labels.map(normalizeFreeLabel).filter((label) => label !== null)
        : [],
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      tapes: Array.isArray(parsed.tapes) ? parsed.tapes : [],
      drawings: Array.isArray(parsed.drawings) ? parsed.drawings : [],
    };
  } catch {
    return EMPTY_DECORATIONS;
  }
}

export interface PendingNewDraft {
  title: string;
  sourceText: string | null;
  mapType: MapType;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  fromAi: boolean;
  createdAt: string;
}

export interface EditorBackupDraft {
  title: string;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  updatedAt: string;
}

export function savePendingNewDraft(draft: PendingNewDraft): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan jika storage penuh
  }
}

export function loadPendingNewDraft(): PendingNewDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as PendingNewDraft) : null;
  } catch {
    return null;
  }
}

export function clearPendingNewDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_DRAFT_KEY);
  } catch {
    // Abaikan
  }
}

export function saveEditorBackup(projectId: string, backup: EditorBackupDraft): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${BACKUP_PREFIX}${projectId}`, JSON.stringify(backup));
  } catch {
    // Abaikan
  }
}

export function loadEditorBackup(projectId: string): EditorBackupDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${BACKUP_PREFIX}${projectId}`);
    return raw ? (JSON.parse(raw) as EditorBackupDraft) : null;
  } catch {
    return null;
  }
}

export function clearEditorBackup(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`${BACKUP_PREFIX}${projectId}`);
  } catch {
    // Abaikan
  }
}

export function saveProjectPreviewNodes(projectId: string, nodes: FlatMindMapNode[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${PREVIEW_PREFIX}${projectId}`, JSON.stringify(nodes));
  } catch {
    // Abaikan
  }
}

export function loadProjectPreviewNodes(projectId: string): FlatMindMapNode[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${PREVIEW_PREFIX}${projectId}`);
    return raw ? (JSON.parse(raw) as FlatMindMapNode[]) : null;
  } catch {
    return null;
  }
}

export function getGuestSaveAck(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(GUEST_SAVE_ACK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGuestSaveAck(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GUEST_SAVE_ACK_KEY, '1');
  } catch {
    // Abaikan
  }
}
