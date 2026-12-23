'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { LangSwitch, useTr } from '@/components/LangProvider';
import { Mascot } from '@/components/Mascot';
import { EditorWorkspace } from '@/components/editor/EditorWorkspace';
import { UI_CLASSES } from '@/config/limits';
import { ApiClientError, getApiErrorTranslationKey, getProjectById } from '@/lib/api';
import { buildHierarchyEdges } from '@/lib/mindmap-utils';
import { loadEditorDecorations, loadPendingNewDraft, type EditorDecorations } from '@/lib/storage';
import type { FlatMindMapNode, MapType, MindMapEdge, SaveStatus } from '@/types/mindmap';

interface LoadedState {
  projectId: string | null;
  title: string;
  mapType: MapType;
  sourceText: string | null;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  decorations: EditorDecorations;
  status: SaveStatus;
  showAiBanner: boolean;
}

function hasLocalDecorations(decorations: EditorDecorations): boolean {
  return (
    decorations.stickies.length > 0 ||
    decorations.stickers.length > 0 ||
    Object.keys(decorations.nodeColors).length > 0 ||
    decorations.bgTheme !== 'dots' ||
    decorations.labels.length > 0 ||
    decorations.sections.length > 0 ||
    decorations.tapes.length > 0 ||
    decorations.drawings.length > 0
  );
}

export default function EditorPage() {
  const tr = useTr();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const rawId = params?.id ?? 'new';

  const [loaded, setLoaded] = useState<LoadedState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState('Tidak dapat membuka mind map');
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    const init = async () => {
      setErrorMsg(null);
      setErrorTitle('Tidak dapat membuka mind map');
      setLoaded(null);

      if (rawId === 'new') {
        const draft = loadPendingNewDraft();
        if (draft && draft.nodes.length > 0) {
          if (!active) return;
          setLoaded({
            projectId: null,
            title: draft.title,
            mapType: draft.mapType,
            sourceText: draft.sourceText,
            nodes: draft.nodes,
            edges:
              draft.edges.length > 0 ? draft.edges : buildHierarchyEdges(draft.nodes),
            decorations: loadEditorDecorations('new'),
            status: 'unsaved',
            showAiBanner: draft.fromAi,
          });
          return;
        }

        // `/editor/new` hanya merupakan tujuan sementara setelah Generate atau membuka contoh.
        // Tanpa draft, arahkan pengguna kembali ke form agar tidak ada proyek demo yang tersimpan tak sengaja.
        router.replace('/create');
        return;
      }

      try {
        const project = await getProjectById(rawId);
        if (!active) return;
        const decorations =
          project.decorations ?? loadEditorDecorations(project.projectId);
        setLoaded({
          projectId: project.projectId,
          title: project.title,
          mapType: project.mapType,
          sourceText: null,
          nodes: project.nodes,
          edges:
            project.edges.length > 0 ? project.edges : buildHierarchyEdges(project.nodes),
          decorations,
          status:
            project.decorations === null && hasLocalDecorations(decorations)
              ? 'unsaved'
              : 'saved',
          showAiBanner: false,
        });
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError) {
          setErrorMsg(getApiErrorTranslationKey(err));
          if (err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN') {
            setErrorTitle('Proyek tidak ditemukan');
          }
        } else {
          setErrorMsg('Terjadi kendala saat membuka proyek. Periksa koneksi lalu coba lagi.');
        }
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [loadAttempt, rawId, router]);

  if (errorMsg) {
    return (
      <div className="mx-auto max-w-md px-4 py-5 text-center">
        <div className="mb-8 flex justify-end">
          <LangSwitch />
        </div>
        <Mascot className="mx-auto w-40" />
        <h1 className="mt-4 font-serif text-4xl">{tr(errorTitle)}</h1>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-[#6B675F]">
          <AlertTriangle size={16} className="shrink-0 text-red-700" aria-hidden="true" />
          <span>{tr(errorMsg)}</span>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            className={UI_CLASSES.btnPrimary}
          >
            {tr('Coba lagi')}
          </button>
          <Link href="/dashboard" className={UI_CLASSES.btnSecondary}>
            {tr('Kembali ke Dashboard')}
          </Link>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="relative flex min-h-screen flex-col items-center justify-center px-4 text-center"
      >
        <div className="absolute right-4 top-4">
          <LangSwitch />
        </div>
        <Loader2 size={32} className="animate-spin text-[#5E60E8]" aria-hidden="true" />
        <p className="mt-3 font-semibold text-[#6B675F]">{tr('Membuka editor mind map...')}</p>
      </div>
    );
  }

  return (
    <EditorWorkspace
      key={loaded.projectId ?? 'new'}
      initialProjectId={loaded.projectId}
      initialTitle={loaded.title}
      initialMapType={loaded.mapType}
      initialSourceText={loaded.sourceText}
      initialNodes={loaded.nodes}
      initialEdges={loaded.edges}
      initialDecorations={loaded.decorations}
      initialStatus={loaded.status}
      showAiBanner={loaded.showAiBanner}
    />
  );
}
