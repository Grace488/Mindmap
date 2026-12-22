'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Mascot } from '@/components/Mascot';
import { EditorWorkspace } from '@/components/editor/EditorWorkspace';
import { UI_CLASSES } from '@/config/limits';
import { ApiClientError, getProjectById } from '@/lib/api';
import { buildDemoNodes, buildHierarchyEdges } from '@/lib/mindmap-utils';
import { loadPendingNewDraft } from '@/lib/storage';
import type { FlatMindMapNode, MapType, MindMapEdge, SaveStatus } from '@/types/mindmap';

interface LoadedState {
  projectId: string | null;
  title: string;
  mapType: MapType;
  sourceText: string | null;
  nodes: FlatMindMapNode[];
  edges: MindMapEdge[];
  status: SaveStatus;
  showAiBanner: boolean;
}

export default function EditorPage() {
  const params = useParams<{ id: string }>();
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
            status: 'unsaved',
            showAiBanner: draft.fromAi,
          });
          return;
        }

        const fallbackNodes = buildDemoNodes();
        if (!active) return;
        setLoaded({
          projectId: null,
          title: 'Mind Map Baru',
          mapType: 'summary',
          sourceText: null,
          nodes: fallbackNodes,
          edges: buildHierarchyEdges(fallbackNodes),
          status: 'unsaved',
          showAiBanner: false,
        });
        return;
      }

      try {
        const project = await getProjectById(rawId);
        if (!active) return;
        setLoaded({
          projectId: project.projectId,
          title: project.title,
          mapType: project.mapType,
          sourceText: null,
          nodes: project.nodes,
          edges:
            project.edges.length > 0 ? project.edges : buildHierarchyEdges(project.nodes),
          status: 'saved',
          showAiBanner: false,
        });
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError) {
          setErrorMsg(err.message);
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
  }, [loadAttempt, rawId]);

  if (errorMsg) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <Mascot className="mx-auto w-40" />
        <h1 className="mt-4 font-serif text-4xl">{errorTitle}</h1>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-[#6B675F]">
          <AlertTriangle size={16} className="shrink-0 text-red-700" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            className={UI_CLASSES.btnPrimary}
          >
            Coba lagi
          </button>
          <Link href="/dashboard" className={UI_CLASSES.btnSecondary}>
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <Loader2 size={32} className="animate-spin text-[#5E60E8]" aria-hidden="true" />
        <p className="mt-3 font-semibold text-[#6B675F]">Membuka editor mind map...</p>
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
      initialStatus={loaded.status}
      showAiBanner={loaded.showAiBanner}
    />
  );
}
