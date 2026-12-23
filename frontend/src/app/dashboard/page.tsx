'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  FolderOpen,
  Loader2,
  Lock,
  MoreVertical,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { LangSwitch, useLang, useTr } from '@/components/LangProvider';
import { Logo } from '@/components/Logo';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/Modal';
import { StaticMindMapPreview } from '@/components/StaticMindMapPreview';
import { useToast } from '@/components/ToastProvider';
import { APP_LIMITS, UI_CLASSES } from '@/config/limits';
import {
  ApiClientError,
  deleteProject,
  getApiErrorMessage,
  getApiErrorTranslationKey,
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
  const tr = useTr();
  const { lang } = useLang();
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
  const [isGuest, setIsGuest] = useState(true);
  const [guestBannerOpen, setGuestBannerOpen] = useState(true);
  const projectRequestIdRef = useRef(0);

  const refreshUser = useCallback(async () => {
    const user = await getCurrentUser();
    if (!user) {
      setUserLabel(null);
      setIsGuest(true);
    } else if (user.is_anonymous) {
      setUserLabel('Tamu');
      setIsGuest(true);
    } else {
      setUserLabel(user.email ?? '');
      setIsGuest(false);
    }
  }, []);

  const loadProjects = useCallback(async (searchText: string) => {
    const requestId = ++projectRequestIdRef.current;
    setLoading(true);
    setFetchError(null);
    try {
      const items = await listProjects(searchText);
      if (requestId !== projectRequestIdRef.current) return;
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
      if (requestId !== projectRequestIdRef.current) return;
      setFetchError(
        getApiErrorTranslationKey(err),
      );
    } finally {
      if (requestId === projectRequestIdRef.current) setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProjects(query);
    }, 250);
    return () => {
      clearTimeout(timer);
      projectRequestIdRef.current += 1;
    };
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
    showToast('ok', tr('Contoh dimuat ke editor'));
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
      showToast('ok', tr('Tersimpan'));
    } catch (err) {
      showToast(
        'err',
        err instanceof ApiClientError
          ? getApiErrorMessage(err, tr)
          : tr('Gagal mengganti nama proyek.'),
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
      showToast('ok', tr('Proyek dihapus'));
    } catch (err) {
      showToast(
        'err',
        err instanceof ApiClientError
          ? getApiErrorMessage(err, tr)
          : tr('Gagal menghapus proyek.'),
      );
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
          aria-label={tr('Ke beranda')}
          className="flex min-h-[44px] items-center gap-2 text-xl font-normal text-[#141414]"
        >
          <Logo />
          <span className="font-serif text-2xl">MindMap AI</span>
        </Link>
        <div className="flex-1" />
        <LangSwitch />
        <button
          type="button"
          onClick={() => setAuthOpen(true)}
          className={UI_CLASSES.btnSecondary}
        >
          {userLabel !== null
            ? tr('Sesi: {name}', {
                name: !userLabel || userLabel === 'Tamu' ? tr(userLabel || 'Akun') : userLabel,
              })
            : tr('Masuk')}
        </button>
        <Link href="/create" className={UI_CLASSES.btnPrimary}>
          <Plus size={18} aria-hidden="true" />
          {tr('Mind Map Baru')}
        </Link>
      </header>

      <h1 className="mb-6 font-serif text-5xl tracking-[-0.005em] sm:text-6xl">
        <em>{tr('Mind map saya')}</em>
      </h1>

      {isGuest && guestBannerOpen && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#DAD6CC] bg-white/70 px-4 py-1 text-sm"
        >
          <Lock size={14} aria-hidden="true" />
          <span className="min-w-[200px] flex-1">
            {tr('Proyek tersimpan di sesi guest ini. Buat akun dari sesi ini agar aksesnya tetap terjaga; masuk ke akun lain tidak memindahkannya.')}
          </span>
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="min-h-[44px] cursor-pointer px-3 font-semibold underline"
          >
            {tr('Masuk')}
          </button>
          <button
            type="button"
            aria-label={tr('Tutup info mode tamu')}
            title={tr('Tutup info mode tamu')}
            onClick={() => setGuestBannerOpen(false)}
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] hover:bg-[#ECE9E1]"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-3">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">{tr('Cari judul')}</span>
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#5E60E8]">
            <Search size={18} aria-hidden="true" />
          </span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Cari judul')}
            className={`${UI_CLASSES.input} !pl-11`}
          />
        </label>
        <label className="flex items-center gap-2 font-medium">
          {tr('Urutkan')}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'new' | 'az')}
            className={`${UI_CLASSES.input} !w-auto`}
          >
            <option value="new">{tr('Terbaru')}</option>
            <option value="az">{tr('Nama A-Z')}</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className={`${UI_CLASSES.card} mx-auto flex max-w-md flex-col items-center p-10 text-center`}
        >
          <Loader2 size={28} className="animate-spin text-[#5E60E8]" aria-hidden="true" />
          <p className="mt-3 font-semibold text-[#6B675F]">{tr('Memuat daftar proyek...')}</p>
        </div>
      ) : fetchError ? (
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-3xl border-2 border-red-200 bg-red-50 p-6"
        >
          <div className="flex items-center gap-2 text-lg font-extrabold text-red-700">
            <AlertTriangle size={20} aria-hidden="true" />
            {tr('Tidak dapat memuat daftar proyek')}
          </div>
          <p className="mt-1 font-semibold text-red-800">{tr(fetchError)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadProjects(query)}
              className={UI_CLASSES.btnPrimary}
            >
              {tr('Coba lagi')}
            </button>
            <button
              type="button"
              onClick={handleOpenDemoSample}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Coba contoh di editor')}
            </button>
          </div>
        </div>
      ) : sortedProjects.length === 0 ? (
        <div className={`${UI_CLASSES.card} mx-auto max-w-md p-8 text-center`}>
          <Mascot className="mx-auto w-28" />
          <h2 className="mt-2 font-serif text-4xl">
            {isEmpty ? tr('Belum ada mind map') : tr('Tidak ada hasil')}
          </h2>
          <p className="mt-1 font-semibold text-[#6B675F]">
            {isEmpty
              ? tr('Mulai dari teks apa pun, AI yang menatanya.')
              : tr('Coba kata kunci lain.')}
          </p>
          {isEmpty && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/create" className={UI_CLASSES.btnPrimary}>
                {tr('Buat yang pertama')}
              </Link>
              <button
                type="button"
                onClick={handleOpenDemoSample}
                className={UI_CLASSES.btnSecondary}
              >
                {tr('Coba contoh')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sortedProjects.map((project) => {
            const previewNodes = cachedPreviews[project.projectId];
            return (
              <li key={project.projectId} className={`${UI_CLASSES.card} mm-project-card relative overflow-hidden hover:border-[#C4B5FD]`}>
                <Link
                  href={`/editor/${project.projectId}`}
                  aria-label={tr('Buka {name}', { name: project.title })}
                  className="block w-full text-left"
                >
                  <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#F1EEE7] [background-image:radial-gradient(#CFCABD_1px,transparent_1px)] [background-size:18px_18px]">
                    {previewNodes ? (
                      <StaticMindMapPreview nodes={previewNodes} scale={0.13} />
                    ) : (
                      <div className="flex items-center gap-2 text-[#5E60E8]/80">
                        <Network size={28} aria-hidden="true" />
                        <span className="font-mono text-xs font-medium uppercase tracking-wider">
                          {tr(MAP_TYPE_LABEL[project.mapType] ?? 'Mind Map')}
                        </span>
                      </div>
                    )}
                    <span className="absolute left-3 top-3 rounded-full border border-[#DAD6CC] bg-white/95 px-2.5 py-0.5 text-xs font-medium text-[#2B2A27]">
                      {tr(MAP_TYPE_LABEL[project.mapType] ?? 'Ringkasan')}
                    </span>
                  </div>
                  <div className="p-4 pr-14">
                    <h3 className="truncate text-lg font-semibold">{project.title}</h3>
                    <p className="text-sm font-semibold text-[#6B675F]">
                      {tr('Diubah {time}', {
                        time: formatRelativeTime(project.updatedAt, lang === 'en' ? 'en-US' : 'id-ID'),
                      })}
                      {` • ${project.nodeCount} ${tr('node')}`}
                    </p>
                  </div>
                </Link>
              <div
                className="absolute bottom-2 right-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label={tr('Menu {name}', { name: project.title })}
                  title={tr('Menu {name}', { name: project.title })}
                  onClick={() =>
                    setOpenMenuId(openMenuId === project.projectId ? null : project.projectId)
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-[#2B2A27] transition hover:bg-[#ECE9E1]"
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
                      className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 font-medium hover:bg-[#F1EEE7]"
                    >
                      <FolderOpen size={16} aria-hidden="true" />
                      {tr('Buka')}
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setRenameTarget({ id: project.projectId, title: project.title });
                      }}
                      className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 font-medium hover:bg-[#F1EEE7]"
                    >
                      <Pencil size={16} aria-hidden="true" />
                      {tr('Ganti nama')}
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setDeleteTarget(project);
                      }}
                      className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 font-medium text-red-600 hover:bg-[#F1EEE7]"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      {tr('Hapus')}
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
        <Modal title={tr('Ganti nama')} onClose={() => !mutating && setRenameTarget(null)}>
          <label className="mb-1 block font-bold" htmlFor="rename-input">
            {tr('Judul')}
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
          <p className="mt-1 text-sm font-semibold text-[#6B675F]">
            {renameTarget.title.length}/{APP_LIMITS.maxTitleLength}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={mutating}
              onClick={() => setRenameTarget(null)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Batal')}
            </button>
            <button
              type="button"
              disabled={mutating || !renameTarget.title.trim()}
              onClick={() => void handleRenameSubmit()}
              className={UI_CLASSES.btnPrimary}
            >
              {mutating && <Loader2 size={16} className="animate-spin" />}
              {tr('Simpan')}
            </button>
          </div>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          title={tr('Hapus Proyek {name}?', { name: deleteTarget.title })}
          onClose={() => !mutating && setDeleteTarget(null)}
        >
          <p className="font-semibold text-[#6B675F]">{tr('Tidak dapat dibatalkan.')}</p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              disabled={mutating}
              onClick={() => setDeleteTarget(null)}
              className={UI_CLASSES.btnSecondary}
            >
              {tr('Batal')}
            </button>
            <button
              type="button"
              disabled={mutating}
              onClick={() => void handleDeleteConfirm()}
              className={UI_CLASSES.btnDanger}
            >
              {mutating && <Loader2 size={16} className="animate-spin" />}
              {tr('Hapus')}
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
