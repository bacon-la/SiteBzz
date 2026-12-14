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
  defaultItemId?: string | null;
  onClose: () => void;
}

export const DocModal: React.FC<DocModalProps> = ({
  isOpen,
  editingDoc,
  defaultProjectId,
  defaultTradeId,
  defaultItemId = null,
  onClose,
}) => {
  const { projects, trades, items, addDocument, updateDocument, deleteDocument } = useStore();

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [tradeId, setTradeId] = useState(defaultTradeId);
  const [docType, setDocType] = useState<DocType>('Proposal');
  const [itemId, setItemId] = useState<string>('');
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
      setItemId(editingDoc.item_id ?? '');
      setNote(editingDoc.note);
    } else {
      setTitle('');
      setUrl('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setTradeId(defaultTradeId || trades[0]?.id || '');
      setDocType('Proposal');
      setItemId(defaultItemId ?? '');
      setNote('');
    }
  }, [isOpen, editingDoc, defaultProjectId, defaultTradeId, defaultItemId, projects, trades]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const projectItems = useMemo(() => {
    return items
      .filter((it) => it.project_id === projectId)
      .sort((a, b) => {
        if (a.status === 'Done' && b.status !== 'Done') return 1;
        if (a.status !== 'Done' && b.status === 'Done') return -1;
        return a.sort_order - b.sort_order;
      });
  }, [items, projectId]);

  if (!isOpen) return null;

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    if (itemId) {
      const stillInProject = items.some(
        (it) => it.id === itemId && it.project_id === nextProjectId
      );
      if (!stillInProject) setItemId('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const safeUrl = sanitizeExternalUrl(url);
    if (!safeUrl) {
      setUrlError('Enter a valid http:// or https:// cloud link (e.g., Google Drive or Dropbox).');
      return;
    }

    const payload = {
      title: title.trim(),
      url: safeUrl,
      project_id: projectId || projects[0]?.id || '',
      trade_id: tradeId || trades[0]?.id || '',
      doc_type: docType,
      item_id: itemId || null,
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
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#334155]">
          <h2
            id="doc-modal-title"
            className="text-base font-bold text-slate-900 dark:text-[#f8fafc]"
          >
            {editingDoc ? 'Edit Document Link' : 'Add Document Link'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="doc-entry-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
          {/* Title */}
          <div>
            <label
              htmlFor="doc-title"
              className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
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
              placeholder="e.g., Original Prime Contract, Revised Electrical Proposal..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
            />
          </div>

          {/* Cloud URL */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="doc-url"
                className="text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Cloud Link (Drive, Dropbox, OneDrive, etc.)
              </label>
              {previewSafeUrl && (
                <a
                  href={previewSafeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#36784a] hover:underline dark:text-emerald-400"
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
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
            />
            {urlError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {urlError}
              </p>
            )}
          </div>

          {/* Project & Trade */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="doc-project"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Project
              </label>
              <select
                id="doc-project"
                value={projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Trade / Sub
              </label>
              <div className="relative flex items-center">
                <span
                  className="pointer-events-none absolute left-3 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: selectedTrade?.color ?? '#475569' }}
                />
                <select
                  id="doc-trade"
                  value={tradeId}
                  onChange={(e) => setTradeId(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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

          {/* Doc Type & Optional Linked Item */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="doc-type"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Doc Type
              </label>
              <select
                id="doc-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocType)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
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
                htmlFor="doc-item"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Linked Task / CO (Optional)
              </label>
              <select
                id="doc-item"
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                <option value="">None (Project-level doc)</option>
                {projectItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    [{it.status}] {it.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Short Note */}
          <div>
            <label
              htmlFor="doc-note"
              className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
            >
              Short Note
            </label>
            <input
              id="doc-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Original signed contract or Revised electrical proposal"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 pb-safe dark:border-[#334155]">
          {editingDoc ? (
            <button
              type="button"
              onClick={handleDelete}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                confirmDelete
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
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
              className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:border-[#334155] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="doc-entry-form"
              className="min-h-[44px] rounded-lg bg-[#36784a] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
            >
              {editingDoc ? 'Save Link' : 'Add Doc'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
