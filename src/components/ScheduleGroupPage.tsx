import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  Check,
  ChevronRight,
  ExternalLink,
  FolderKanban,
  Link2,
  Paperclip,
  Plus,
  RotateCcw,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ScheduleItem } from '../types';
import { formatDurationLabel, formatShortDate } from '../utils/dates';

export const NEW_GROUP_DRAFT_KEY = 'sitebzz_new_group_draft';

interface NewGroupDraft {
  id: string;
  title: string;
  project_id: string;
  note: string;
}

function makeGroupId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `grp_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readNewGroupDraft(): NewGroupDraft | null {
  try {
    const raw = localStorage.getItem(NEW_GROUP_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NewGroupDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : makeGroupId(),
      title: typeof parsed.title === 'string' ? parsed.title : '',
      project_id: typeof parsed.project_id === 'string' ? parsed.project_id : '',
      note: typeof parsed.note === 'string' ? parsed.note : '',
    };
  } catch {
    return null;
  }
}

function clearNewGroupDraft(): void {
  try {
    localStorage.removeItem(NEW_GROUP_DRAFT_KEY);
  } catch {
    // ignore
  }
}

interface ScheduleGroupPageProps {
  mode: 'new' | 'edit';
  scheduleGroupId: string | null;
  defaultProjectId: string;
  onClose: () => void;
  onOpenScopeItem: (scopeId: string) => void;
  onCreateNewScopeInGroup: (groupId: string, projectId: string) => void;
}

export const ScheduleGroupPage: React.FC<ScheduleGroupPageProps> = ({
  mode,
  scheduleGroupId,
  defaultProjectId,
  onClose,
  onOpenScopeItem,
  onCreateNewScopeInGroup,
}) => {
  const {
    projects,
    trades,
    subcontractors,
    scheduleItems,
    scopeItems,
    documents,
    addScheduleGroup,
    updateScheduleGroup,
    deleteScheduleGroup,
    addScopeItem,
    markScopeItemDone,
    reopenScopeItem,
    assignScopeToGroup,
    reorderScopeItem,
    linkDocumentToScheduleGroup,
  } = useStore();

  const existingGroup: ScheduleItem | null = useMemo(() => {
    if (mode !== 'edit' || !scheduleGroupId) return null;
    return scheduleItems.find((g) => g.id === scheduleGroupId) ?? null;
  }, [mode, scheduleGroupId, scheduleItems]);

  const fallbackProjectId = defaultProjectId || projects[0]?.id || '';
  const fallbackTradeId = trades[0]?.id || '';

  const [draftId, setDraftId] = useState<string>(() => makeGroupId());
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(fallbackProjectId);
  const [note, setNote] = useState('');
  const [titleWarning, setTitleWarning] = useState(false);

  // Inline quick-add scope inside group
  const [newScopeTitle, setNewScopeTitle] = useState('');
  const [newScopeTradeId, setNewScopeTradeId] = useState(fallbackTradeId);

  // Assign existing standalone scope picker
  const [showAssignStandalone, setShowAssignStandalone] = useState(false);
  // Link existing doc picker
  const [showLinkDocSelect, setShowLinkDocSelect] = useState(false);
  // Delete confirm
  const [confirmDelete, setConfirmDelete] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const hydratedKeyRef = useRef<string>('');

  useEffect(() => {
    const key = mode === 'edit' ? `edit:${scheduleGroupId ?? ''}` : 'new';
    if (hydratedKeyRef.current === key) return;
    hydratedKeyRef.current = key;

    setConfirmDelete(false);
    setShowAssignStandalone(false);
    setShowLinkDocSelect(false);
    setTitleWarning(false);
    setNewScopeTitle('');
    setNewScopeTradeId(fallbackTradeId);

    if (mode === 'edit') {
      if (!existingGroup) return;
      setDraftId(existingGroup.id);
      setTitle(existingGroup.title);
      setProjectId(existingGroup.project_id);
      setNote(existingGroup.note);
      return;
    }

    const saved = readNewGroupDraft();
    if (saved) {
      const validProj = projects.some((p) => p.id === saved.project_id)
        ? saved.project_id
        : fallbackProjectId;
      setDraftId(saved.id);
      setTitle(saved.title);
      setProjectId(validProj);
      setNote(saved.note);
    } else {
      setDraftId(makeGroupId());
      setTitle('');
      setProjectId(fallbackProjectId);
      setNote('');
    }
  }, [mode, scheduleGroupId, existingGroup, fallbackProjectId, fallbackTradeId, projects]);

  useEffect(() => {
    if (mode !== 'new') return;
    const hasContent = title.trim().length > 0 || note.trim().length > 0;
    if (!hasContent) {
      clearNewGroupDraft();
      return;
    }
    try {
      localStorage.setItem(
        NEW_GROUP_DRAFT_KEY,
        JSON.stringify({ id: draftId, title, project_id: projectId, note })
      );
    } catch {
      // ignore
    }
  }, [mode, draftId, title, projectId, note]);

  const autoSavePatch = useCallback(
    (patch: Partial<Omit<ScheduleItem, 'id' | 'created_at'>>) => {
      if (mode !== 'edit' || !existingGroup) return;
      updateScheduleGroup(existingGroup.id, patch);
    },
    [mode, existingGroup, updateScheduleGroup]
  );

  const ensureGroupPersisted = useCallback((): ScheduleItem | null => {
    if (mode === 'edit' && existingGroup) return existingGroup;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setTitleWarning(true);
      titleInputRef.current?.focus();
      return null;
    }
    const created = addScheduleGroup({
      id: draftId,
      project_id: projectId || fallbackProjectId,
      title: cleanTitle,
      note: note.trim(),
    });
    clearNewGroupDraft();
    return created;
  }, [mode, existingGroup, title, draftId, projectId, fallbackProjectId, note, addScheduleGroup]);

  const commitAndClose = useCallback(
    (source: 'back' | 'save') => {
      const cleanTitle = title.trim();
      if (mode === 'edit') {
        if (existingGroup && cleanTitle) {
          updateScheduleGroup(existingGroup.id, {
            title: cleanTitle,
            project_id: projectId,
            note: note.trim(),
          });
        }
        onClose();
        return;
      }

      if (!cleanTitle) {
        if (source === 'save' && note.trim()) {
          setTitleWarning(true);
          titleInputRef.current?.focus();
          return;
        }
        clearNewGroupDraft();
        onClose();
        return;
      }

      addScheduleGroup({
        id: draftId,
        project_id: projectId || fallbackProjectId,
        title: cleanTitle,
        note: note.trim(),
      });
      clearNewGroupDraft();
      onClose();
    },
    [
      mode,
      existingGroup,
      title,
      projectId,
      note,
      draftId,
      fallbackProjectId,
      addScheduleGroup,
      updateScheduleGroup,
      onClose,
    ]
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        commitAndClose('back');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [commitAndClose]);

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t])), [trades]);
  const subcontractorMap = useMemo(
    () => new Map(subcontractors.map((s) => [s.id, s])),
    [subcontractors]
  );

  const linkedScopes = useMemo(() => {
    if (mode !== 'edit' || !existingGroup) return [];
    return scopeItems
      .filter((s) => s.schedule_item_id === existingGroup.id)
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [mode, existingGroup, scopeItems]);

  const openLinkedScopes = useMemo(
    () => linkedScopes.filter((s) => s.status !== 'done'),
    [linkedScopes]
  );
  const doneLinkedScopes = useMemo(
    () => linkedScopes.filter((s) => s.status === 'done'),
    [linkedScopes]
  );

  const standaloneSameProjectScopes = useMemo(() => {
    return scopeItems
      .filter((s) => s.project_id === projectId && s.schedule_item_id === null)
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        return a.sort_order - b.sort_order;
      });
  }, [scopeItems, projectId]);

  const groupDocs = useMemo(() => {
    if (mode !== 'edit' || !existingGroup) return [];
    return documents.filter((d) => d.schedule_item_id === existingGroup.id);
  }, [mode, existingGroup, documents]);

  const linkableGroupDocs = useMemo(() => {
    if (mode !== 'edit' || !existingGroup) return [];
    return documents.filter(
      (d) => d.project_id === existingGroup.project_id && d.schedule_item_id !== existingGroup.id
    );
  }, [mode, existingGroup, documents]);

  if (mode === 'edit' && !existingGroup) {
    return null;
  }

  const openScopeIds = openLinkedScopes.map((s) => s.id);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (titleWarning && val.trim()) setTitleWarning(false);
    if (val.trim()) {
      autoSavePatch({ title: val.trim() });
    }
  };

  const handleProjectSelect = (nextProjId: string) => {
    setProjectId(nextProjId);
    autoSavePatch({ project_id: nextProjId });
  };

  const handleNoteChange = (val: string) => {
    setNote(val);
    autoSavePatch({ note: val });
  };

  const handleQuickAddScopeInGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newScopeTitle.trim();
    if (!clean) return;
    const grp = ensureGroupPersisted();
    if (!grp) return;

    const createdScope = addScopeItem({
      project_id: grp.project_id,
      schedule_item_id: grp.id,
      trade_id: newScopeTradeId || fallbackTradeId,
      subcontractor_id: null,
      title: clean,
      duration_days: 1,
      stage: 'planned',
      start_date: null,
      depends_on: [],
      status: 'open',
      note: '',
    });
    setNewScopeTitle('');
    if (mode === 'new') {
      onOpenScopeItem(createdScope.id);
    }
  };

  const handleDeleteOrDiscard = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (mode === 'edit' && existingGroup) {
      deleteScheduleGroup(existingGroup.id);
    } else {
      clearNewGroupDraft();
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#f2f5f3] text-[#111a16] dark:bg-[#0f172a] dark:text-[#f8fafc]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-page-heading"
    >
      {/* STICKY TOP BAR */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#d1dad5] bg-white px-2 sm:px-4 dark:border-[#334155] dark:bg-[#1e293b]">
        <button
          type="button"
          onClick={() => commitAndClose('back')}
          aria-label="Save and go back"
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg px-2 text-[14px] font-bold text-[#111a16] transition-colors hover:bg-[#f2f5f3] dark:text-[#f8fafc] dark:hover:bg-[#0f172a]"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <h1
          id="group-page-heading"
          className="inline-flex items-center gap-1.5 truncate text-[15px] font-bold text-[#111a16] dark:text-[#f8fafc]"
        >
          <FolderKanban className="h-4 w-4 text-[#2e6c4a] dark:text-[#80ad95]" />
          <span>{mode === 'new' ? 'New Schedule Group' : 'Edit Schedule Group'}</span>
        </h1>

        <div className="w-10" />
      </header>

      {/* SCROLLABLE FULL-PAGE BODY */}
      <div className="flex-1 overflow-y-auto px-3 py-3 sm:px-4 sm:py-4">
        <div className="mx-auto max-w-2xl space-y-3.5 pb-6">
          {/* 1. TITLE & PROJECT */}
          <section className="space-y-3 rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <div>
              <label
                htmlFor="group-title-input"
                className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]"
              >
                Group Title
              </label>
              <input
                ref={titleInputRef}
                id="group-title-input"
                type="text"
                autoFocus={mode === 'new'}
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g., Fireplace, Kitchen, Master Bath..."
                className={`min-h-[44px] w-full rounded-lg border bg-[#f2f5f3] px-3 text-[17px] font-bold text-[#111a16] placeholder:font-normal placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:bg-[#0f172a] dark:text-[#f8fafc] ${
                  titleWarning
                    ? 'border-[#dc2626] ring-2 ring-[#dc2626]/30'
                    : 'border-[#d1dad5] dark:border-[#334155]'
                }`}
              />
              {titleWarning && (
                <p className="mt-1 text-[12px] font-semibold text-[#dc2626] dark:text-red-400">
                  Enter a group title before saving or adding scopes.
                </p>
              )}
            </div>

            <div>
              <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                Project
              </span>
              <div className="flex flex-wrap gap-1.5">
                {projects.map((p) => {
                  const active = p.id === projectId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProjectSelect(p.id)}
                      className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-[13px] font-bold transition-colors ${
                        active
                          ? 'border-[#80ad95] bg-[#80ad95] text-[#0c1d14]'
                          : 'border-[#d1dad5] bg-[#f2f5f3] text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]'
                      }`}
                    >
                      <span className="font-mono-tabular mr-1">{p.short_code}</span>
                      <span className="font-semibold opacity-90">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 2. LINKED SCOPE ITEMS */}
          <section className="space-y-3 rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  Scope Items ({linkedScopes.length})
                </h2>
                {linkedScopes.length > 0 && (
                  <span className="font-mono-tabular rounded bg-[#80ad95]/20 px-2 py-0.5 text-[12px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                    {doneLinkedScopes.length}/{linkedScopes.length} done
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {standaloneSameProjectScopes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAssignStandalone((prev) => !prev)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#d1dad5] bg-[#f2f5f3] px-2.5 text-[12px] font-bold text-[#111a16] hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>
                      {showAssignStandalone
                        ? 'Hide Standalone'
                        : `Assign Existing (${standaloneSameProjectScopes.length})`}
                    </span>
                  </button>
                )}

                {mode === 'edit' && existingGroup && (
                  <button
                    type="button"
                    onClick={() =>
                      onCreateNewScopeInGroup(existingGroup.id, existingGroup.project_id)
                    }
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[#80ad95] px-2.5 text-[12px] font-bold text-[#0c1d14] hover:bg-[#6d9b83]"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                    <span>Full Scope Form</span>
                  </button>
                )}
              </div>
            </div>

            {/* Assign Existing Standalone Scope Picker */}
            {showAssignStandalone && standaloneSameProjectScopes.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-[#80ad95] bg-[#f2f5f3] p-2 dark:bg-[#0f172a]">
                <span className="block text-[12px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                  Pull existing standalone scopes into this group:
                </span>
                <div className="max-h-52 space-y-1 overflow-y-auto">
                  {standaloneSameProjectScopes.map((sc) => {
                    const tr = tradeMap.get(sc.trade_id);
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          const grp = ensureGroupPersisted();
                          if (!grp) return;
                          assignScopeToGroup(sc.id, grp.id);
                        }}
                        className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-md border border-[#d1dad5] bg-white px-2.5 py-1.5 text-left text-[13px] transition-colors hover:border-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: tr?.color ?? '#475569' }}
                          />
                          <span
                            className={`truncate font-semibold ${
                              sc.status === 'done'
                                ? 'text-[#42524a] line-through dark:text-slate-500'
                                : 'text-[#111a16] dark:text-[#f8fafc]'
                            }`}
                          >
                            {sc.title}
                          </span>
                        </span>
                        <span className="shrink-0 rounded bg-[#80ad95]/20 px-2 py-0.5 text-[11px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                          + Pull In
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Inline Add Scope Item */}
            <form
              onSubmit={handleQuickAddScopeInGroup}
              className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-2 dark:border-[#334155] dark:bg-[#0f172a]"
            >
              <input
                type="text"
                value={newScopeTitle}
                onChange={(e) => setNewScopeTitle(e.target.value)}
                placeholder="Quick-add scope inside this group..."
                className="min-h-[38px] min-w-[160px] flex-1 rounded-md border border-[#d1dad5] bg-white px-2.5 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
              />
              <select
                aria-label="New scope trade"
                value={newScopeTradeId}
                onChange={(e) => setNewScopeTradeId(e.target.value)}
                className="min-h-[38px] rounded-md border border-[#d1dad5] bg-white px-2 text-[12px] font-semibold text-[#111a16] focus:border-[#80ad95] focus:outline-none dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]"
              >
                {trades.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newScopeTitle.trim()}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-md bg-[#80ad95] px-3 text-[13px] font-bold text-[#0c1d14] hover:bg-[#6d9b83] disabled:opacity-40"
              >
                <Plus className="h-4 w-4 stroke-[2.75]" />
                <span>Add Scope</span>
              </button>
            </form>

            {/* Open Linked Scope Items */}
            {openLinkedScopes.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#d1dad5] px-3 py-4 text-center text-[13px] text-[#42524a] dark:border-[#334155] dark:text-[#94a3b8]">
                {doneLinkedScopes.length > 0
                  ? 'All scopes in this group are complete!'
                  : 'No scope items linked yet. Add one above or pull in an existing standalone scope.'}
              </p>
            ) : (
              <div className="space-y-1.5">
                {openLinkedScopes.map((sc, idx) => {
                  const trade = tradeMap.get(sc.trade_id);
                  const sub = sc.subcontractor_id
                    ? subcontractorMap.get(sc.subcontractor_id)
                    : undefined;
                  const isInProg = sc.status === 'in_progress';
                  return (
                    <div
                      key={sc.id}
                      className={`flex items-center gap-1.5 rounded-lg border p-2 ${
                        isInProg
                          ? 'border-[#80ad95] bg-[#80ad95]/10 dark:bg-[#80ad95]/15'
                          : 'border-[#d1dad5] bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#0f172a]'
                      }`}
                    >
                      {/* Left Edge: 40x40 Check-Circle */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          markScopeItemDone(sc.id);
                        }}
                        aria-label={`Complete "${sc.title}"`}
                        className="group/chk flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#80ad95]/15 active:scale-95"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#80ad95] bg-white text-transparent transition-colors group-hover/chk:bg-[#80ad95] group-hover/chk:text-[#0c1d14] dark:bg-[#1e293b]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      </button>

                      {/* Scope info — tap to open Scope Editor */}
                      <button
                        type="button"
                        onClick={() => onOpenScopeItem(sc.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[15px] font-bold text-[#111a16] hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:hover:text-[#80ad95]">
                            {sc.title}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#42524a] dark:text-[#94a3b8]" />
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                          {isInProg && (
                            <span className="rounded bg-[#80ad95] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#0c1d14]">
                              IN PROG
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: trade?.color ?? '#475569' }}
                            />
                            <span>
                              {trade?.name ?? 'Trade'}
                              {sub ? ` · ${sub.name}` : ''}
                            </span>
                          </span>
                          {trade?.is_self_performed && (
                            <span className="rounded bg-[#80ad95] px-1 py-0.5 text-[10px] font-extrabold leading-none text-[#0c1d14]">
                              ME
                            </span>
                          )}
                          <span className="font-mono-tabular">
                            · {formatDurationLabel(sc.duration_days)}
                          </span>
                          {sc.start_date && (
                            <span className="font-mono-tabular inline-flex items-center gap-0.5">
                              · <Calendar className="h-3 w-3" />
                              {formatShortDate(sc.start_date)}
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Unlink from group */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          assignScopeToGroup(sc.id, null);
                        }}
                        title="Remove from group (keep as standalone)"
                        aria-label={`Remove "${sc.title}" from group`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#42524a] hover:bg-white hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#1e293b] dark:hover:text-white"
                      >
                        <Unlink className="h-4 w-4" />
                      </button>

                      {/* Right Edge: Stacked Up/Down Reorder Controls */}
                      <div className="flex min-w-[40px] shrink-0 flex-col gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderScopeItem(sc.id, 'up', openScopeIds);
                          }}
                          aria-label={`Move "${sc.title}" up`}
                          className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === openLinkedScopes.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            reorderScopeItem(sc.id, 'down', openScopeIds);
                          }}
                          aria-label={`Move "${sc.title}" down`}
                          className="flex h-[22px] w-10 items-center justify-center rounded border border-[#d1dad5] bg-white text-[#42524a] transition-colors hover:border-[#80ad95] hover:text-[#111a16] disabled:opacity-25 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-white"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Completed Scopes in Group */}
            {doneLinkedScopes.length > 0 && (
              <div className="space-y-1 border-t border-[#d1dad5] pt-2 dark:border-[#334155]">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]">
                  Completed in Group ({doneLinkedScopes.length})
                </span>
                {doneLinkedScopes.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 rounded-md bg-[#f2f5f3] px-2.5 py-1.5 text-[13px] dark:bg-[#0f172a]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenScopeItem(sc.id)}
                      className="min-w-0 flex-1 truncate text-left text-[#42524a] line-through hover:text-[#111a16] dark:text-[#94a3b8]"
                    >
                      {sc.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => reopenScopeItem(sc.id)}
                      className="inline-flex shrink-0 items-center gap-1 text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reopen
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. GROUP DOCS (Master plans/specs linked via schedule_item_id) */}
          {mode === 'edit' && existingGroup && (
            <section className="rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#111a16] dark:text-[#f8fafc]">
                  <Paperclip className="h-4 w-4" />
                  <span>Group Docs ({groupDocs.length})</span>
                </h2>
                {linkableGroupDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowLinkDocSelect((prev) => !prev)}
                    className="text-[12px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                  >
                    {showLinkDocSelect ? 'Hide' : '+ Link Existing Doc'}
                  </button>
                )}
              </div>

              {showLinkDocSelect && linkableGroupDocs.length > 0 && (
                <div className="mb-2 space-y-1 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] p-1.5 dark:border-[#334155] dark:bg-[#0f172a]">
                  {linkableGroupDocs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        linkDocumentToScheduleGroup(doc.id, existingGroup.id);
                        setShowLinkDocSelect(false);
                      }}
                      className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[13px] font-medium text-[#111a16] hover:bg-white dark:text-slate-200 dark:hover:bg-[#1e293b]"
                    >
                      <span className="truncate">{doc.title}</span>
                      <span className="shrink-0 text-[11px] font-bold text-[#2e6c4a] dark:text-[#80ad95]">
                        Link
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {groupDocs.length === 0 ? (
                <p className="text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                  No master plans or group-level docs linked yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {groupDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-2.5 py-2 dark:border-[#334155] dark:bg-[#0f172a]"
                    >
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-bold text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{doc.title}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => linkDocumentToScheduleGroup(doc.id, null)}
                        className="shrink-0 text-[12px] font-semibold text-[#42524a] hover:text-[#dc2626] dark:text-[#94a3b8]"
                      >
                        Unlink
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. GROUP NOTE */}
          <section className="rounded-xl border border-[#d1dad5] bg-white p-3 dark:border-[#334155] dark:bg-[#1e293b]">
            <label
              htmlFor="group-note-input"
              className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-[#42524a] dark:text-[#94a3b8]"
            >
              Group Note
            </label>
            <textarea
              id="group-note-input"
              rows={3}
              value={note}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder="Overall area sequence notes, finishes, or homeowner decisions..."
              className="w-full rounded-lg border border-[#d1dad5] bg-[#f2f5f3] px-3 py-2 text-[14px] text-[#111a16] placeholder:text-[#42524a]/60 focus:border-[#80ad95] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#f8fafc]"
            />
          </section>

          {/* 5. DELETE GROUP (preserves child scopes as standalone) */}
          <div className="flex items-center justify-center pt-2">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 dark:border-red-500/40 dark:bg-red-500/10">
                <span className="text-[13px] font-semibold text-[#b91c1c] dark:text-red-300">
                  {mode === 'edit'
                    ? 'Delete group? Linked scopes stay as standalone.'
                    : 'Discard this draft?'}
                </span>
                <button
                  type="button"
                  onClick={handleDeleteOrDiscard}
                  className="min-h-[36px] rounded-lg bg-[#dc2626] px-3 text-[13px] font-bold text-white hover:bg-red-700"
                >
                  {mode === 'edit' ? 'Yes, Delete Group' : 'Yes, Discard'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[36px] rounded-lg border border-[#d1dad5] bg-white px-3 text-[13px] font-semibold text-[#42524a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-[#dc2626]/85 transition-colors hover:bg-red-500/10 hover:text-[#dc2626] dark:text-red-400/85 dark:hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
                <span>{mode === 'edit' ? 'Delete Schedule Group' : 'Discard Draft'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* STICKY BOTTOM BAR */}
      <footer className="sticky bottom-0 z-20 shrink-0 border-t border-[#d1dad5] bg-white px-3 py-2.5 pb-safe sm:px-4 dark:border-[#334155] dark:bg-[#1e293b]">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={() => commitAndClose('save')}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#80ad95] px-4 text-[16px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] active:scale-[0.99]"
          >
            <Check className="h-5 w-5 stroke-[2.75]" />
            <span>Save Group &amp; Close</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
