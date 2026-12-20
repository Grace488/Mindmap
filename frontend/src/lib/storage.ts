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

export interface EditorDecorations {
  stickies: StickyNoteItem[];
  stickers: StickerItem[];
  nodeColors: Record<string, string>;
}

const EMPTY_DECORATIONS: EditorDecorations = {
  stickies: [],
  stickers: [],
  nodeColors: {},
};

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
