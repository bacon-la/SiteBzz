import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DOC_TYPES, DocType, ProjectDocument } from '../types';
import { sanitizeExternalUrl } from '../utils/url';

interface DocModalProps {
  isOpen: boolean;
  editingDoc: ProjectDocument | null;
  defaultProjectId: string;
  defaultTradeId: string;
  defaultScheduleItemId?: string | null;
  defaultScopeItemId?: string | null;
  onClose: () => void;
}

export const DocModal: React.FC<DocModalProps> = ({
  isOpen,
  editingDoc,
  defaultProjectId,
  defaultTradeId,
  defaultScheduleItemId = null,
  defaultScopeItemId = null,
  onClose,
}) => {
  const {
    projects,
    trades,
    scheduleItems,
    scopeItems,
    addDocument,
    updateDocument,
    deleteDocument,
  } = useStore();

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [tradeId, setTradeId] = useState(defaultTradeId);
  const [docType, setDocType] = useState<DocType>('Proposal');
  const [scheduleItemId, setScheduleItemId] = useState<string>('');
  const [scopeItemId, setScopeItemId] = useState<string>('');
  const [note, setNote] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setUrlError(null);

    if (editingDoc) {
      setTitle(editingDoc.title);
      setUrl(editingDoc.url);
      setProjectId(editingDoc.project_id);
      setTradeId(editingDoc.trade_id);
      setDocType(editingDoc.doc_type);
      setScheduleItemId(editingDoc.schedule_item_id ?? '');
      setScopeItemId(editingDoc.scope_item_id ?? '');
      setNote(editingDoc.note);
    } else {
      setTitle('');
      setUrl('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setTradeId(defaultTradeId || trades[0]?.id || '');
      setDocType('Proposal');
      setScheduleItemId(defaultScheduleItemId ?? '');
      setScopeItemId(defaultScopeItemId ?? '');
      setNote('');
    }
  }, [
    isOpen,
    editingDoc,
    defaultProjectId,
    defaultTradeId,
    defaultScheduleItemId,
    defaultScopeItemId,
    projects,
    trades,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const groupMap = useMemo(
    () => new Map(scheduleItems.map((g) => [g.id, g])),
    [scheduleItems]
  );

  const projectGroups = useMemo(() => {
    return scheduleItems
      .filter((g) => g.project_id === projectId)
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [scheduleItems, projectId]);

  const projectScopes = useMemo(() => {
    return scopeItems
      .filter((s) => s.project_id === projectId)
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        return a.sort_order - b.sort_order;
      });
  }, [scopeItems, projectId]);

  if (!isOpen) return null;

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    if (scheduleItemId) {
      const stillInProject = scheduleItems.some(
        (g) => g.id === scheduleItemId && g.project_id === nextProjectId
      );
      if (!stillInProject) setScheduleItemId('');
    }
    if (scopeItemId) {
      const stillInProject = scopeItems.some(
        (s) => s.id === scopeItemId && s.project_id === nextProjectId
      );
      if (!stillInProject) setScopeItemId('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const safeUrl = sanitizeExternalUrl(url);
    if (!safeUrl) {
      setUrlError(
        'Enter a valid http:// or https:// cloud link (e.g., Google Drive or Dropbox).'
      );
      return;
    }

    const payload = {
      title: title.trim(),
      url: safeUrl,
      project_id: projectId || projects[0]?.id || '',
      trade_id: tradeId || trades[0]?.id || '',
      doc_type: docType,
      schedule_item_id: scheduleItemId || null,
      scope_item_id: scopeItemId || null,
      task_id: editingDoc?.task_id ?? null,
      note: note.trim(),
    };

    if (editingDoc) {
      updateDocument(editingDoc.id, payload);
    } else {
      addDocument(payload);
    }
    onClose();
  };

  const handleDelete = () => {
    if (!editingDoc) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteDocument(editingDoc.id);
    onClose();
  };

  const selectedTrade = trades.find((t) => t.id === tradeId);
  const previewSafeUrl = sanitizeExternalUrl(url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-modal-title"
    >
      <div
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-xl border border-[#d1dad5] bg-white shadow-2xl sm:max-w-lg sm:rounded-xl dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#d1dad5] px-4 py-2.5 dark:border-[#334155]">
          <h2
            id="doc-modal-title"
            className="text-[17px] font-bold text-[#111a16] dark:text-[#f8fafc]"
          >
            {editingDoc ? 'Edit Document Link' : 'Add Document Link'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#f2f5f3] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          id="doc-entry-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5"
        >
          <div>
            <label
              htmlFor="doc-title"
              className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
            >
              Document Title
            </label>
            <input
              id="doc-title"
              type="text"
              required
              autoFocus={!editingDoc}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Original Prime Contract, Fireplace Elevation..."
              className="min-h-[42px] w-full rounded-lg border border-[#d1dad5] bg-white px-3 text-[15px] font-semibold text-[#111a16] placeholder:font-normal placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="doc-url"
                className="text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
              >
                Cloud Link (Drive, Dropbox, OneDrive, etc.)
              </label>
              {previewSafeUrl && (
                <a
                  href={previewSafeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                >
                  <span>Test link</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <input
              id="doc-url"
              type="text"
              required
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://drive.google.com/file/d/..."
              className="min-h-[42px] w-full rounded-lg border border-[#d1dad5] bg-white px-3 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
            {urlError && (
              <p className="mt-1 text-[12px] font-semibold text-[#dc2626] dark:text-red-400">
                {urlError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="doc-project"
                className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
              >
                Project
              </label>
              <select
                id="doc-project"
                value={projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.short_code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="doc-trade"
                className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
              >
                Trade / Sub
              </label>
              <div className="relative flex items-center">
                <span
                  className="pointer-events-none absolute left-2.5 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: selectedTrade?.color ?? '#475569' }}
                />
                <select
                  id="doc-trade"
                  value={tradeId}
                  onChange={(e) => setTradeId(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white py-1.5 pl-7 pr-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                >
                  {trades.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="doc-type"
                className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
              >
                Doc Type
              </label>
              <select
                id="doc-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocType)}
                className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="doc-schedule-group"
                className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
              >
                Linked Schedule Group
              </label>
              <select
                id="doc-schedule-group"
                value={scheduleItemId}
                onChange={(e) => setScheduleItemId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                <option value="">None</option>
                {projectGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="doc-scope-item"
              className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
            >
              Linked Scope Item
            </label>
            <select
              id="doc-scope-item"
              value={scopeItemId}
              onChange={(e) => setScopeItemId(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-2.5 text-[14px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            >
              <option value="">None (Project or Group-level doc)</option>
              {projectScopes.map((s) => {
                const grp = s.schedule_item_id ? groupMap.get(s.schedule_item_id) : null;
                const prefix = grp ? `${grp.title} › ` : '';
                return (
                  <option key={s.id} value={s.id}>
                    [{s.status === 'done' ? 'Done' : s.stage}] {prefix}
                    {s.title}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label
              htmlFor="doc-note"
              className="mb-1 block text-[13px] font-semibold text-[#42524a] dark:text-[#94a3b8]"
            >
              Short Note
            </label>
            <input
              id="doc-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Original signed contract or Revised electrical proposal"
              className="min-h-[40px] w-full rounded-lg border border-[#d1dad5] bg-white px-3 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
          </div>
        </form>

        <div className="flex items-center justify-between gap-2 border-t border-[#d1dad5] px-4 py-3 pb-safe dark:border-[#334155]">
          {editingDoc ? (
            <button
              type="button"
              onClick={handleDelete}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-bold transition-colors ${
                confirmDelete
                  ? 'bg-[#dc2626] text-white hover:bg-red-700'
                  : 'text-[#dc2626] hover:bg-red-500/10 dark:text-red-400'
              }`}
            >
              <Trash2 className="h-4 w-4" />
              <span>{confirmDelete ? 'Confirm Delete' : 'Delete'}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-[#d1dad5] px-4 py-2 text-[14px] font-semibold text-[#42524a] transition-colors hover:bg-[#f2f5f3] dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="doc-entry-form"
              className="min-h-[42px] rounded-lg bg-[#80ad95] px-5 py-2 text-[14px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
            >
              {editingDoc ? 'Save Link' : 'Add Doc'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
