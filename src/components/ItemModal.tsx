import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  DOC_TYPES,
  DocType,
  ITEM_STATUSES,
  ITEM_TYPES,
  ItemStage,
  ItemStatus,
  ItemType,
  WorkItem,
} from '../types';
import { formatShortDate } from '../utils/dates';
import { evaluateItemDependencies } from '../utils/dependencies';
import { sanitizeExternalUrl } from '../utils/url';

interface ItemModalProps {
  isOpen: boolean;
  editingItem: WorkItem | null;
  defaultProjectId: string;
  defaultTradeId: string;
  defaultStatus: ItemStatus;
  defaultDate?: string | null;
  onClose: () => void;
}

export const ItemModal: React.FC<ItemModalProps> = ({
  isOpen,
  editingItem,
  defaultProjectId,
  defaultTradeId,
  defaultStatus,
  defaultDate = null,
  onClose,
}) => {
  const {
    projects,
    trades,
    items,
    documents,
    addItem,
    updateItem,
    deleteItem,
    markItemDone,
    restoreItem,
    addDocument,
    linkDocumentToItem,
  } = useStore();

  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [tradeId, setTradeId] = useState(defaultTradeId);
  const [type, setType] = useState<ItemType>('Task');
  const [status, setStatus] = useState<ItemStatus>(defaultStatus);
  const [stage, setStage] = useState<ItemStage>('none');
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [note, setNote] = useState('');
  const [dependsOn, setDependsOn] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Linked Docs state (tracks linked doc IDs during creation or editing)
  const [stagedDocIds, setStagedDocIds] = useState<string[]>([]);
  const [pickerDocId, setPickerDocId] = useState<string>('');
  const [showQuickAddDoc, setShowQuickAddDoc] = useState(false);
  const [quickDocTitle, setQuickDocTitle] = useState('');
  const [quickDocUrl, setQuickDocUrl] = useState('');
  const [quickDocType, setQuickDocType] = useState<DocType>('Proposal');
  const [quickDocNote, setQuickDocNote] = useState('');
  const [quickDocError, setQuickDocError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setShowQuickAddDoc(false);
    setPickerDocId('');
    setQuickDocTitle('');
    setQuickDocUrl('');
    setQuickDocNote('');
    setQuickDocError(null);

    if (editingItem) {
      setTitle(editingItem.title);
      setProjectId(editingItem.project_id);
      setTradeId(editingItem.trade_id);
      setType(editingItem.type);
      setStatus(editingItem.status);
      setStage(editingItem.stage);
      setScheduledDate(editingItem.scheduled_date ?? '');
      setNote(editingItem.note);
      setDependsOn(editingItem.depends_on ?? []);
      setStagedDocIds([]);
    } else {
      setTitle('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setTradeId(defaultTradeId || trades[0]?.id || '');
      setType('Task');
      setStatus(defaultStatus);
      if (defaultDate) {
        setStage('scheduled');
        setScheduledDate(defaultDate);
      } else {
        setStage('none');
        setScheduledDate('');
      }
      setNote('');
      setDependsOn([]);
      setStagedDocIds([]);
    }
  }, [
    isOpen,
    editingItem,
    defaultProjectId,
    defaultTradeId,
    defaultStatus,
    defaultDate,
    projects,
    trades,
  ]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Same-project open items eligible for "Blocked By"
  const sameProjectCandidates = useMemo(() => {
    return items
      .filter((candidate) => {
        if (editingItem && candidate.id === editingItem.id) return false;
        if (candidate.project_id !== projectId) return false;
        return candidate.status !== 'Done' || dependsOn.includes(candidate.id);
      })
      .sort((a, b) => {
        if (a.status === 'Done' && b.status !== 'Done') return 1;
        if (a.status !== 'Done' && b.status === 'Done') return -1;
        return a.sort_order - b.sort_order;
      });
  }, [items, projectId, editingItem, dependsOn]);

  // Documents currently linked to this item (live when editing, staged when creating)
  const linkedDocs = useMemo(() => {
    if (editingItem) {
      return documents.filter((doc) => doc.item_id === editingItem.id);
    }
    return documents.filter((doc) => stagedDocIds.includes(doc.id));
  }, [documents, editingItem, stagedDocIds]);

  // Other same-project documents available to link
  const availableProjectDocs = useMemo(() => {
    const linkedSet = new Set(linkedDocs.map((d) => d.id));
    return documents.filter(
      (doc) => doc.project_id === projectId && !linkedSet.has(doc.id)
    );
  }, [documents, projectId, linkedDocs]);

  // Live dependency preview while editing
  const previewEval = useMemo(() => {
    const draftItem: WorkItem = {
      id: editingItem?.id ?? '__draft__',
      project_id: projectId,
      trade_id: tradeId,
      title: title || 'Draft',
      type,
      status,
      stage: scheduledDate ? 'scheduled' : stage,
      scheduled_date: scheduledDate || null,
      sort_order: editingItem?.sort_order ?? 999,
      depends_on: dependsOn,
      note,
      created_at: editingItem?.created_at ?? new Date().toISOString(),
      status_updated_at: editingItem?.status_updated_at ?? new Date().toISOString(),
    };
    return evaluateItemDependencies(draftItem, items);
  }, [editingItem, projectId, tradeId, title, type, status, stage, scheduledDate, dependsOn, note, items]);

  if (!isOpen) return null;

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    setDependsOn((prev) =>
      prev.filter((depId) => {
        const dep = items.find((i) => i.id === depId);
        return dep && dep.project_id === nextProjectId;
      })
    );
    setPickerDocId('');
    if (!editingItem) {
      setStagedDocIds((prev) =>
        prev.filter((docId) => {
          const doc = documents.find((d) => d.id === docId);
          return doc && doc.project_id === nextProjectId;
        })
      );
    }
  };

  const handleStageChange = (nextStage: ItemStage) => {
    setStage(nextStage);
    if (nextStage !== 'scheduled') {
      setScheduledDate('');
    }
  };

  const handleDateChange = (val: string) => {
    setScheduledDate(val);
    if (val) {
      setStage('scheduled');
    } else if (stage === 'scheduled') {
      setStage('planned');
    }
  };

  const toggleDependency = (depId: string) => {
    setDependsOn((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  };

  const handleLinkExistingDoc = () => {
    if (!pickerDocId) return;
    if (editingItem) {
      linkDocumentToItem(pickerDocId, editingItem.id);
    } else {
      setStagedDocIds((prev) => (prev.includes(pickerDocId) ? prev : [...prev, pickerDocId]));
    }
    setPickerDocId('');
  };

  const handleUnlinkDoc = (docId: string) => {
    if (editingItem) {
      linkDocumentToItem(docId, null);
    } else {
      setStagedDocIds((prev) => prev.filter((id) => id !== docId));
    }
  };

  const handleQuickAddDoc = () => {
    const cleanTitle = quickDocTitle.trim();
    const safeUrl = sanitizeExternalUrl(quickDocUrl);
    if (!cleanTitle) {
      setQuickDocError('Enter a document title.');
      return;
    }
    if (!safeUrl) {
      setQuickDocError('Enter a valid http:// or https:// cloud link.');
      return;
    }

    const created = addDocument({
      project_id: projectId || projects[0]?.id || '',
      trade_id: tradeId || trades[0]?.id || '',
      item_id: editingItem ? editingItem.id : null,
      title: cleanTitle,
      doc_type: quickDocType,
      url: safeUrl,
      note: quickDocNote.trim(),
    });

    if (created && !editingItem) {
      setStagedDocIds((prev) => [...prev, created.id]);
    }

    setQuickDocTitle('');
    setQuickDocUrl('');
    setQuickDocNote('');
    setQuickDocError(null);
    setShowQuickAddDoc(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const resolvedStage: ItemStage = scheduledDate
      ? 'scheduled'
      : stage === 'scheduled'
      ? 'planned'
      : stage;

    const payload = {
      title: title.trim(),
      project_id: projectId || projects[0]?.id || '',
      trade_id: tradeId || trades[0]?.id || '',
      type,
      status,
      stage: resolvedStage,
      scheduled_date: resolvedStage === 'scheduled' ? scheduledDate : null,
      note: note.trim(),
      depends_on: dependsOn,
    };

    if (editingItem) {
      updateItem(editingItem.id, payload);
    } else {
      const created = addItem(payload);
      // Bind any staged documents to the newly created item
      for (const docId of stagedDocIds) {
        linkDocumentToItem(docId, created.id);
      }
    }
    onClose();
  };

  const handleDelete = () => {
    if (!editingItem) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteItem(editingItem.id);
    onClose();
  };

  const selectedTrade = trades.find((t) => t.id === tradeId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-w-xl sm:rounded-2xl dark:border-[#334155] dark:bg-[#1e293b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#334155]">
          <h2
            id="item-modal-title"
            className="text-base font-bold text-slate-900 dark:text-[#f8fafc]"
          >
            {editingItem ? 'Edit Item' : 'Add Item'}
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

        {/* Prominent Mark Complete / Reopen Action Strip */}
        {editingItem && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-[#334155] dark:bg-[#0f172a]/70">
            {editingItem.status === 'Done' ? (
              <button
                type="button"
                onClick={() => {
                  restoreItem(editingItem.id);
                  onClose();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#36784a] bg-[#36784a]/15 px-4 py-2.5 text-sm font-semibold text-[#36784a] transition-colors hover:bg-[#36784a]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:text-emerald-300"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reopen Item</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  markItemDone(editingItem.id);
                  onClose();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
              >
                <CheckCircle2 className="h-4 w-4 stroke-[2.25]" />
                <span>Mark Complete</span>
              </button>
            )}
          </div>
        )}

        {/* Scrollable Form Body */}
        <form id="item-entry-form" onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Title */}
          <div>
            <label
              htmlFor="item-title"
              className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
            >
              Title
            </label>
            <input
              id="item-title"
              type="text"
              required
              autoFocus={!editingItem}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Pour front landing, CO #14 electrical upgrade..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
            />
          </div>

          {/* Project & Trade */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="item-project"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Project
              </label>
              <select
                id="item-project"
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
                htmlFor="item-trade"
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
                  id="item-trade"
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

          {/* Type & Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="item-type"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Type
              </label>
              <select
                id="item-type"
                value={type}
                onChange={(e) => setType(e.target.value as ItemType)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="item-status"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
              >
                Status
              </label>
              <select
                id="item-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ItemStatus)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
              >
                {ITEM_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Schedule Stage & Optional Date */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]/70">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Schedule Stage
              </span>
              <span className="text-[11px] text-slate-400 dark:text-[#94a3b8]">
                Assigning a date marks Scheduled
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'none', label: 'None' },
                  { id: 'planned', label: 'Planned' },
                  { id: 'scheduled', label: 'Scheduled' },
                ] as { id: ItemStage; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleStageChange(opt.id)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    stage === opt.id
                      ? 'bg-[#36784a] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#94a3b8]" />
                <input
                  type="date"
                  aria-label="Scheduled date"
                  value={scheduledDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="font-mono-tabular min-h-[42px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                />
              </div>
              {scheduledDate && (
                <button
                  type="button"
                  onClick={() => handleDateChange('')}
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Note */}
          <div>
            <label
              htmlFor="item-note"
              className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-[#94a3b8]"
            >
              Field Note / Status Note
            </label>
            <textarea
              id="item-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Specs, sub contact note, waiting reason, or site access detail..."
              className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
            />
          </div>

          {/* LINKED DOCS SECTION */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#334155] dark:bg-[#0f172a]/70">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-500 dark:text-[#94a3b8]" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Linked Docs ({linkedDocs.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowQuickAddDoc((prev) => !prev);
                  setQuickDocError(null);
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#36784a] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#2c633d]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{showQuickAddDoc ? 'Close' : 'Quick Add URL'}</span>
              </button>
            </div>

            {/* Currently Linked Docs List */}
            {linkedDocs.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {linkedDocs.map((doc) => {
                  const safeUrl = sanitizeExternalUrl(doc.url);
                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-[#334155] dark:bg-[#1e293b]"
                    >
                      <a
                        href={safeUrl ?? '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          if (!safeUrl) e.preventDefault();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-[#36784a] dark:hover:text-emerald-300"
                      >
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#0f172a] dark:text-[#94a3b8]">
                          {doc.doc_type}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-800 dark:text-[#f8fafc]">
                          {doc.title}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleUnlinkDoc(doc.id)}
                        aria-label={`Unlink ${doc.title}`}
                        title="Unlink from this item"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-[#0f172a]"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Pick Existing Same-Project Document */}
            {availableProjectDocs.length > 0 && (
              <div className="mt-2.5 flex items-center gap-2">
                <select
                  aria-label="Link existing project document"
                  value={pickerDocId}
                  onChange={(e) => setPickerDocId(e.target.value)}
                  className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
                >
                  <option value="">Link an existing doc from this project...</option>
                  {availableProjectDocs.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      [{doc.doc_type}] {doc.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!pickerDocId}
                  onClick={handleLinkExistingDoc}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#334155] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Link</span>
                </button>
              </div>
            )}

            {/* Quick-Add New Doc URL Mini Form */}
            {showQuickAddDoc && (
              <div className="mt-2.5 space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-[#334155] dark:bg-[#1e293b]">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={quickDocTitle}
                    onChange={(e) => setQuickDocTitle(e.target.value)}
                    placeholder="Doc title (e.g., Sub Quote #2)"
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] sm:col-span-2 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <select
                    aria-label="Quick doc type"
                    value={quickDocType}
                    onChange={(e) => setQuickDocType(e.target.value as DocType)}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  >
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={quickDocUrl}
                  onChange={(e) => {
                    setQuickDocUrl(e.target.value);
                    if (quickDocError) setQuickDocError(null);
                  }}
                  placeholder="https://drive.google.com/..."
                  className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                />

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickDocNote}
                    onChange={(e) => setQuickDocNote(e.target.value)}
                    placeholder="Short note (optional)"
                    className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddDoc}
                    className="min-h-[36px] shrink-0 rounded-lg bg-[#36784a] px-3 text-xs font-semibold text-white hover:bg-[#2c633d]"
                  >
                    Save & Link
                  </button>
                </div>

                {quickDocError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {quickDocError}
                  </p>
                )}
              </div>
            )}

            {linkedDocs.length === 0 && availableProjectDocs.length === 0 && !showQuickAddDoc && (
              <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                No docs linked yet. Tap Quick Add URL to attach a proposal, CO PDF, or plan sheet.
              </p>
            )}
          </div>

          {/* Blocked By Multi-Select (Same-Project Open Items) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600 dark:text-[#94a3b8]">
                Blocked By (Same Project)
              </label>
              {previewEval.hasDependencies && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    previewEval.isReady
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-300'
                  }`}
                >
                  {previewEval.isReady ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Blocked ({previewEval.openBlockers.length})
                    </>
                  )}
                </span>
              )}
            </div>

            {previewEval.hasConflict && (
              <div className="mb-2 rounded-lg border border-yellow-400/40 bg-yellow-400/15 p-2.5 text-xs text-yellow-900 dark:text-yellow-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-yellow-600 dark:text-yellow-400" />
                  <span>Schedule Conflict Detected</span>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {previewEval.conflictReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {sameProjectCandidates.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-400 dark:border-[#334155] dark:text-slate-500">
                No other open items in this project to select as blockers.
              </div>
            ) : (
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                {sameProjectCandidates.map((cand) => {
                  const selected = dependsOn.includes(cand.id);
                  const isDone = cand.status === 'Done';
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => toggleDependency(cand.id)}
                      className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-[#36784a]/15 text-slate-900 dark:bg-[#36784a]/25 dark:text-[#f8fafc]'
                          : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-[#1e293b]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            selected
                              ? 'border-[#36784a] bg-[#36784a] text-white'
                              : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-[#1e293b]'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span
                          className={`truncate font-medium ${isDone ? 'line-through opacity-70' : ''}`}
                        >
                          {cand.title}
                        </span>
                      </div>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400 dark:text-[#94a3b8]">
                        {isDone
                          ? 'Done'
                          : cand.scheduled_date
                          ? formatShortDate(cand.scheduled_date)
                          : cand.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </form>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 pb-safe dark:border-[#334155]">
          {editingItem ? (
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
              form="item-entry-form"
              className="min-h-[44px] rounded-lg bg-[#36784a] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
            >
              {editingItem ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
