'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  FolderOpen,
  Loader2,
  MoreVertical,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { StaticMindMapPreview } from '@/components/StaticMindMapPreview';
import { useToast } from '@/components/ToastProvider';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import {
  ApiClientError,
  deleteProject,
  listProjects,
  renameProject,
} from '@/lib/api';
import {
  buildDemoNodes,
  buildHierarchyEdges,
  formatRelativeTime,
  SAMPLE_SOURCE_TEXT,
} from '@/lib/mindmap-utils';
import { loadProjectPreviewNodes, savePendingNewDraft } from '@/lib/storage';
import { getCurrentUser } from '@/lib/supabase';
import type { FlatMindMapNode, MapType, ProjectSummary } from '@/types/mindmap';

const MAP_TYPE_LABEL: Record<MapType, string> = {
  summary: 'Ringkasan',
  brainstorming: 'Brainstorming',
  planning: 'Perencanaan',
};

export default function DashboardPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [cachedPreviews, setCachedPreviews] = useState<Record<string, FlatMindMapNode[]>>({});
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'new' | 'az'>('new');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [mutating, setMutating] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [userLabel, setUserLabel] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    const user = await getCurrentUser();
    if (!user) {
      setUserLabel(null);
    } else if (user.is_anonymous) {
      setUserLabel('Guest');
    } else {
      setUserLabel(user.email ?? 'Akun');
    }
  }, []);

  const loadProjects = useCallback(async (searchText: string) => {
    setLoading(true);
    setFetchError(null);
    try {
      const items = await listProjects(searchText);
      setProjects(items);
      const previews: Record<string, FlatMindMapNode[]> = {};
      for (const item of items) {
        const cached = loadProjectPreviewNodes(item.projectId);
        if (cached && cached.length > 0) {
          previews[item.projectId] = cached;
        }
      }
      setCachedPreviews(previews);
      void refreshUser();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFetchError(err.message);
      } else {
        setFetchError('Gagal memuat daftar proyek.');
      }
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProjects(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, loadProjects]);

  useEffect(() => {
    const handleOutside = () => setOpenMenuId(null);
    if (openMenuId) {
      window.addEventListener('click', handleOutside);
      return () => window.removeEventListener('click', handleOutside);
    }
  }, [openMenuId]);

  const sortedProjects = useMemo(() => {
    const filtered = projects.filter((p) =>
      p.title.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return [...filtered].sort((a, b) =>
      sortBy === 'new'
        ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        : a.title.localeCompare(b.title, 'id-ID'),
    );
  }, [projects, query, sortBy]);

  const handleOpenDemoSample = () => {
    const nodes = buildDemoNodes();
    const edges = buildHierarchyEdges(nodes);
    savePendingNewDraft({
      title: 'Rencana Peluncuran Produk',
      sourceText: SAMPLE_SOURCE_TEXT,
      mapType: 'planning',
      nodes,
      edges,
      fromAi: true,
      createdAt: new Date().toISOString(),
    });
    showToast('ok', 'Contoh dimuat ke editor');
    router.push('/editor/new');
  };

  const handleRenameSubmit = async () => {
    if (!renameTarget || !renameTarget.title.trim()) return;
    setMutating(true);
    try {
      const updated = await renameProject(renameTarget.id, { title: renameTarget.title.trim() });
      setProjects((prev) =>
        prev.map((p) => (p.projectId === renameTarget.id ? { ...p, ...updated } : p)),
      );
      setRenameTarget(null);
      showToast('ok', 'Tersimpan');
    } catch (err) {
      showToast(
        'err',
        err instanceof ApiClientError ? err.message : 'Gagal mengganti nama proyek.',
      );
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setMutating(true);
    try {
      await deleteProject(deleteTarget.projectId);
      setProjects((prev) => prev.filter((p) => p.projectId !== deleteTarget.projectId));
      setDeleteTarget(null);
      showToast('ok', 'Proyek dihapus');
    } catch (err) {
      showToast('err', err instanceof ApiClientError ? err.message : 'Gagal menghapus proyek.');
    } finally {
      setMutating(false);
    }
  };

  const isEmpty = !loading && !fetchError && projects.length === 0 && !query.trim();

  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <Link
          href="/"
          aria-label="Ke beranda"
          className="flex min-h-[44px] items-center gap-2 text-xl font-black text-[#1E1B4B]"
        >
          <Network size={26} className="text-[#6B4FD8]" aria-hidden="true" />
          MindMap AI
        </Link>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setAuthOpen(true)}
          className={UI_CLASSES.btnSecondary}
        >
          {userLabel ? `Sesi: ${userLabel}` : 'Masuk'}
        </button>
        <Link href="/create" className={UI_CLASSES.btnPrimary}>
          <Plus size={18} aria-hidden="true" />
          Mind Map Baru
        </Link>
      </header>

      <h1 className="mb-4 text-3xl font-black">Mind map saya</h1>

      <div className="mb-6 flex flex-wrap gap-3">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">Cari judul</span>
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6B4FD8]">
            <Search size={18} aria-hidden="true" />
          </span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul"
            className={`${UI_CLASSES.input} !pl-11`}
          />
        </label>
        <label className="flex items-center gap-2 font-bold">
          Urutkan
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'new' | 'az')}
            className={`${UI_CLASSES.input} !w-auto`}
          >
            <option value="new">Terbaru</option>
            <option value="az">Nama A-Z</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className={`${UI_CLASSES.card} mx-auto flex max-w-md flex-col items-center p-10 text-center`}>
          <Loader2 size={28} className="animate-spin text-[#6B4FD8]" aria-hidden="true" />
          <p className="mt-3 font-extrabold text-[#5B5488]">Memuat daftar proyek...</p>
        </div>
      ) : fetchError ? (
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-3xl border-2 border-red-200 bg-red-50 p-6"
        >
          <div className="flex items-center gap-2 text-lg font-extrabold text-red-700">
            <AlertTriangle size={20} aria-hidden="true" />
            Tidak dapat memuat daftar proyek
          </div>
          <p className="mt-1 font-semibold text-red-800">{fetchError}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadProjects(query)}
              className={UI_CLASSES.btnPrimary}
            >
              Coba lagi
            </button>
            <button
              type="button"
              onClick={handleOpenDemoSample}
              className={UI_CLASSES.btnSecondary}
            >
              Coba contoh di editor
            </button>
          </div>
        </div>
      ) : sortedProjects.length === 0 ? (
        <div className={`${UI_CLASSES.card} mx-auto max-w-md p-8 text-center`}>
          <Mascot className="mx-auto w-28" />
          <h2 className="mt-2 text-2xl font-black">
            {isEmpty ? 'Belum ada mind map' : 'Tidak ada hasil'}
          </h2>
          <p className="mt-1 font-semibold text-[#5B5488]">
            {isEmpty
              ? 'Mulai dari teks apa pun, AI yang menatanya.'
              : 'Coba kata kunci lain.'}
          </p>
          {isEmpty && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/create" className={UI_CLASSES.btnPrimary}>
                Buat yang pertama
              </Link>
              <button
                type="button"
                onClick={handleOpenDemoSample}
                className={UI_CLASSES.btnSecondary}
              >
                Coba contoh
              </button>
            </div>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sortedProjects.map((project) => {
            const previewNodes = cachedPreviews[project.projectId];
            return (
              <li key={project.projectId} className={`${UI_CLASSES.card} relative overflow-hidden transition hover:border-[#C4B5FD]`}>
                <Link
                  href={`/editor/${project.projectId}`}
                  aria-label={`Buka ${project.title}`}
                  className="block w-full text-left"
                >
                  <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#F5F3FF]">
                    {previewNodes ? (
                      <StaticMindMapPreview nodes={previewNodes} scale={0.13} />
                    ) : (
                      <div className="flex items-center gap-2 text-[#8B7CF6]/80">
                        <Network size={28} aria-hidden="true" />
                        <span className="text-xs font-extrabold uppercase tracking-wider">
                          {MAP_TYPE_LABEL[project.mapType] ?? 'Mind Map'}
                        </span>
                      </div>
                    )}
                    <span className="absolute left-3 top-3 rounded-full border border-[#E4E0FB] bg-white/95 px-2.5 py-0.5 text-xs font-extrabold text-[#4C3BA8]">
                      {MAP_TYPE_LABEL[project.mapType] ?? 'Ringkasan'}
                    </span>
                  </div>
                  <div className="p-4 pr-14">
                    <h3 className="truncate text-lg font-extrabold">{project.title}</h3>
                    <p className="text-sm font-semibold text-[#5B5488]">
                      Diubah {formatRelativeTime(project.updatedAt)}
                      {previewNodes ? ` • ${previewNodes.length} node` : ''}
                    </p>
                  </div>
                </Link>
              <div
                className="absolute bottom-2 right-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label={`Menu ${project.title}`}
                  title={`Menu ${project.title}`}
                  onClick={() =>
                    setOpenMenuId(openMenuId === project.projectId ? null : project.projectId)
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#4C3BA8] transition hover:bg-[#EDE9FE]"
                >
                  <MoreVertical size={18} aria-hidden="true" />
                </button>
                {openMenuId === project.projectId && (
                  <div
                    role="menu"
                    className={`${UI_CLASSES.card} absolute bottom-12 right-0 z-20 w-44 p-1`}
                  >
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        router.push(`/editor/${project.projectId}`);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 font-bold hover:bg-[#F3F0FF]"
                    >
                      <FolderOpen size={16} aria-hidden="true" />
                      Buka
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setRenameTarget({ id: project.projectId, title: project.title });
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 font-bold hover:bg-[#F3F0FF]"
                    >
                      <Pencil size={16} aria-hidden="true" />
                      Ganti nama
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setDeleteTarget(project);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 font-bold text-red-600 hover:bg-[#F3F0FF]"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      )}

      {renameTarget && (
        <Modal title="Ganti nama" onClose={() => !mutating && setRenameTarget(null)}>
          <label className="mb-1 block font-bold" htmlFor="rename-input">
            Judul
          </label>
          <input
            id="rename-input"
            autoFocus
            maxLength={APP_LIMITS.maxTitleLength}
            value={renameTarget.title}
            onChange={(e) => setRenameTarget({ ...renameTarget, title: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && renameTarget.title.trim()) {
                void handleRenameSubmit();
              }
            }}
            className={UI_CLASSES.input}
          />
          <p className="mt-1 text-sm font-semibold text-[#5B5488]">
            {renameTarget.title.length}/{APP_LIMITS.maxTitleLength}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={mutating}
              onClick={() => setRenameTarget(null)}
              className={UI_CLASSES.btnSecondary}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={mutating || !renameTarget.title.trim()}
              onClick={() => void handleRenameSubmit()}
              className={UI_CLASSES.btnPrimary}
            >
              {mutating && <Loader2 size={16} className="animate-spin" />}
              Simpan
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          title={`Hapus Proyek ${deleteTarget.title}?`}
          onClose={() => !mutating && setDeleteTarget(null)}
        >
          <p className="font-semibold text-[#5B5488]">Tidak dapat dibatalkan.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={mutating}
              onClick={() => setDeleteTarget(null)}
              className={UI_CLASSES.btnSecondary}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={mutating}
              onClick={() => void handleDeleteConfirm()}
              className={UI_CLASSES.btnDanger}
            >
              {mutating && <Loader2 size={16} className="animate-spin" />}
              Hapus
            </button>
          </div>
        </Modal>
      )}

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => void loadProjects(query)}
        />
      )}
    </div>
  );
}
