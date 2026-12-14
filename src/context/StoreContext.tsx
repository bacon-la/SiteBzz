import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PROJECTS,
  DEFAULT_TRADES,
  createSampleDocuments,
  createSampleItems,
} from '../data/defaults';
import {
  DOC_TYPES,
  DocType,
  ExportPayload,
  ItemStage,
  ItemStatus,
  Project,
  ProjectDocument,
  ThemeMode,
  Trade,
  WorkItem,
} from '../types';
import { sanitizeExternalUrl } from '../utils/url';

const STORAGE_KEYS = {
  PROJECTS: 'siterun_projects',
  TRADES: 'siterun_trades',
  ITEMS: 'siterun_items',
  DOCUMENTS: 'siterun_documents',
  THEME: 'siterun_theme',
  INITIALIZED: 'siterun_initialized_v1',
  DOCS_SEEDED: 'siterun_docs_seeded_v1',
} as const;

export interface ToastNotice {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface StoreContextValue {
  projects: Project[];
  trades: Trade[];
  items: WorkItem[];
  documents: ProjectDocument[];
  theme: ThemeMode;
  toast: ToastNotice | null;
  dismissToast: () => void;
  setTheme: (mode: ThemeMode) => void;

  // Item CRUD & workflow actions
  addItem: (
    data: Omit<WorkItem, 'id' | 'created_at' | 'status_updated_at' | 'sort_order'>
  ) => WorkItem;
  updateItem: (id: string, patch: Partial<Omit<WorkItem, 'id' | 'created_at'>>) => void;
  deleteItem: (id: string) => void;
  markItemDone: (id: string) => void;
  restoreItem: (id: string) => void;
  moveItemStatus: (id: string, nextStatus: ItemStatus, updatedNote?: string) => void;
  addToSchedulePlanned: (id: string) => void;
  setItemScheduledDate: (id: string, date: string | null) => void;
  reorderScheduleItem: (id: string, direction: 'up' | 'down', visibleIds: string[]) => void;

  // Document CRUD
  addDocument: (
    data: Omit<ProjectDocument, 'id' | 'updated_at'>
  ) => ProjectDocument | null;
  updateDocument: (
    id: string,
    patch: Partial<Omit<ProjectDocument, 'id'>>
  ) => boolean;
  deleteDocument: (id: string) => void;
  linkDocumentToItem: (docId: string, itemId: string | null) => void;

  // Project CRUD
  addProject: (name: string, shortCode: string) => void;
  updateProject: (id: string, name: string, shortCode: string) => void;
  deleteProject: (id: string) => { ok: boolean; error?: string };

  // Trade CRUD
  addTrade: (name: string, color: string) => void;
  updateTrade: (id: string, name: string, color: string) => void;
  deleteTrade: (id: string) => { ok: boolean; error?: string };

  // Backup / Reset
  exportJson: () => ExportPayload;
  importJson: (raw: unknown) => { ok: boolean; error?: string };
  clearSampleData: () => void;
  reloadSampleData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readStoredArray<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function readInitialState(): {
  projects: Project[];
  trades: Trade[];
  items: WorkItem[];
  documents: ProjectDocument[];
  theme: ThemeMode;
} {
  let theme: ThemeMode = 'dark';
  try {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
    if (savedTheme === 'light' || savedTheme === 'dark') {
      theme = savedTheme;
    }
  } catch {
    theme = 'dark';
  }

  let initialized = false;
  let docsSeeded = false;
  try {
    initialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED) === 'true';
    docsSeeded = localStorage.getItem(STORAGE_KEYS.DOCS_SEEDED) === 'true';
  } catch {
    initialized = false;
    docsSeeded = false;
  }

  const storedProjects = readStoredArray<Project>(STORAGE_KEYS.PROJECTS);
  const storedTrades = readStoredArray<Trade>(STORAGE_KEYS.TRADES);
  const storedItems = readStoredArray<WorkItem>(STORAGE_KEYS.ITEMS);
  const storedDocuments = readStoredArray<ProjectDocument>(STORAGE_KEYS.DOCUMENTS);

  if (!initialized && !storedItems) {
    const projects = storedProjects && storedProjects.length > 0 ? storedProjects : DEFAULT_PROJECTS;
    const trades = storedTrades && storedTrades.length > 0 ? storedTrades : DEFAULT_TRADES;
    const items = createSampleItems();
    const documents = storedDocuments ?? createSampleDocuments();
    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
      localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(items));
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(documents));
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      localStorage.setItem(STORAGE_KEYS.DOCS_SEEDED, 'true');
    } catch {
      // Ignore quota errors
    }
    return { projects, trades, items, documents, theme };
  }

  const projects = storedProjects && storedProjects.length > 0 ? storedProjects : DEFAULT_PROJECTS;
  const trades = storedTrades && storedTrades.length > 0 ? storedTrades : DEFAULT_TRADES;
  const items = storedItems ?? [];

  // If upgrading an existing workspace that has never seeded sample documents, seed them once
  let documents = storedDocuments ?? [];
  if (!docsSeeded && storedDocuments === null) {
    const sampleDocs = createSampleDocuments().map((doc) => ({
      ...doc,
      project_id: projects.some((p) => p.id === doc.project_id)
        ? doc.project_id
        : projects[0].id,
      trade_id: trades.some((t) => t.id === doc.trade_id) ? doc.trade_id : trades[0].id,
      item_id:
        doc.item_id && items.some((it) => it.id === doc.item_id) ? doc.item_id : null,
    }));
    documents = sampleDocs;
    try {
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(documents));
      localStorage.setItem(STORAGE_KEYS.DOCS_SEEDED, 'true');
    } catch {
      // ignore
    }
  }

  return { projects, trades, items, documents, theme };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => readInitialState(), []);
  const [projects, setProjects] = useState<Project[]>(initial.projects);
  const [trades, setTrades] = useState<Trade[]>(initial.trades);
  const [items, setItems] = useState<WorkItem[]>(initial.items);
  const [documents, setDocuments] = useState<ProjectDocument[]>(initial.documents);
  const [theme, setThemeState] = useState<ThemeMode>(initial.theme);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((message: string, undoLabel?: string, onUndo?: () => void) => {
    const id = generateId('toast');
    setToast({ id, message, undoLabel, onUndo });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync theme with DOM class and localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist four flat top-level arrays to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
    } catch {
      // ignore
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
    } catch {
      // ignore
    }
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(documents));
    } catch {
      // ignore
    }
  }, [documents]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const addItem = useCallback(
    (data: Omit<WorkItem, 'id' | 'created_at' | 'status_updated_at' | 'sort_order'>): WorkItem => {
      const now = new Date().toISOString();
      const stage: ItemStage = data.scheduled_date
        ? 'scheduled'
        : data.stage === 'scheduled'
        ? 'planned'
        : data.stage;
      const newId = generateId('item');

      const createdItem: WorkItem = {
        ...data,
        id: newId,
        stage,
        scheduled_date: stage === 'scheduled' ? data.scheduled_date : null,
        sort_order: 1,
        depends_on: Array.isArray(data.depends_on) ? data.depends_on : [],
        note: data.note.trim(),
        title: data.title.trim(),
        created_at: now,
        status_updated_at: now,
      };

      setItems((prev) => {
        const maxOrder = prev.reduce((max, it) => Math.max(max, it.sort_order), 0);
        return [...prev, { ...createdItem, sort_order: maxOrder + 1 }];
      });

      showToast(`Added "${createdItem.title}"`);
      return createdItem;
    },
    [showToast]
  );

  const updateItem = useCallback(
    (id: string, patch: Partial<Omit<WorkItem, 'id' | 'created_at'>>) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const statusChanged = patch.status !== undefined && patch.status !== item.status;
          const nextScheduledDate =
            patch.scheduled_date !== undefined ? patch.scheduled_date : item.scheduled_date;
          let nextStage: ItemStage = patch.stage !== undefined ? patch.stage : item.stage;

          if (patch.scheduled_date !== undefined) {
            if (patch.scheduled_date) {
              nextStage = 'scheduled';
            } else if (nextStage === 'scheduled') {
              nextStage = 'planned';
            }
          } else if (nextStage !== 'scheduled') {
            if (patch.stage === 'none' || patch.stage === 'planned') {
              return {
                ...item,
                ...patch,
                stage: nextStage,
                scheduled_date: null,
                status_updated_at: statusChanged
                  ? new Date().toISOString()
                  : patch.status_updated_at ?? item.status_updated_at,
              };
            }
          }

          return {
            ...item,
            ...patch,
            stage: nextStage,
            scheduled_date: nextStage === 'scheduled' ? nextScheduledDate : null,
            status_updated_at: statusChanged
              ? new Date().toISOString()
              : patch.status_updated_at ?? item.status_updated_at,
          };
        })
      );
    },
    []
  );

  const deleteItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target) {
          showToast(`Deleted "${target.title}"`);
        }
        return prev
          .filter((i) => i.id !== id)
          .map((i) =>
            i.depends_on.includes(id)
              ? { ...i, depends_on: i.depends_on.filter((depId) => depId !== id) }
              : i
          );
      });
      // Unlink any documents previously tied to this deleted item
      setDocuments((prev) =>
        prev.map((doc) => (doc.item_id === id ? { ...doc, item_id: null } : doc))
      );
    },
    [showToast]
  );

  const markItemDone = useCallback(
    (id: string) => {
      let previousStatus: ItemStatus = 'Action';
      let previousUpdated = new Date().toISOString();
      let title = '';

      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (!target) return prev;
        previousStatus = target.status;
        previousUpdated = target.status_updated_at;
        title = target.title;
        return prev.map((i) =>
          i.id === id
            ? { ...i, status: 'Done', status_updated_at: new Date().toISOString() }
            : i
        );
      });

      if (title) {
        showToast(`Completed "${title}"`, 'Undo', () => {
          setItems((prev) =>
            prev.map((i) =>
              i.id === id
                ? { ...i, status: previousStatus, status_updated_at: previousUpdated }
                : i
            )
          );
        });
      }
    },
    [showToast]
  );

  const restoreItem = useCallback(
    (id: string) => {
      setItems((prev) =>
        prev.map((i) =>
          i.id === id
            ? { ...i, status: 'Action', status_updated_at: new Date().toISOString() }
            : i
        )
      );
      showToast('Restored item to Action');
    },
    [showToast]
  );

  const moveItemStatus = useCallback(
    (id: string, nextStatus: ItemStatus, updatedNote?: string) => {
      setItems((prev) =>
        prev.map((i) =>
          i.id === id
            ? {
                ...i,
                status: nextStatus,
                note: updatedNote !== undefined ? updatedNote.trim() : i.note,
                status_updated_at: new Date().toISOString(),
              }
            : i
        )
      );
      showToast(`Moved to ${nextStatus}`);
    },
    [showToast]
  );

  const addToSchedulePlanned = useCallback(
    (id: string) => {
      setItems((prev) => {
        const maxOrder = prev.reduce((max, it) => Math.max(max, it.sort_order), 0);
        return prev.map((i) => {
          if (i.id !== id) return i;
          if (i.stage === 'planned' || i.stage === 'scheduled') return i;
          return {
            ...i,
            stage: 'planned',
            sort_order: i.sort_order || maxOrder + 1,
          };
        });
      });
      showToast('Added to Schedule (Planned)');
    },
    [showToast]
  );

  const setItemScheduledDate = useCallback((id: string, date: string | null) => {
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        if (date) {
          return { ...i, stage: 'scheduled', scheduled_date: date };
        }
        return { ...i, stage: 'planned', scheduled_date: null };
      })
    );
  }, []);

  const reorderScheduleItem = useCallback(
    (id: string, direction: 'up' | 'down', visibleIds: string[]) => {
      const currentIdx = visibleIds.indexOf(id);
      if (currentIdx === -1) return;
      const swapIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= visibleIds.length) return;

      const swapId = visibleIds[swapIdx];

      setItems((prev) => {
        const currentItem = prev.find((i) => i.id === id);
        const swapItem = prev.find((i) => i.id === swapId);
        if (!currentItem || !swapItem) return prev;

        const orderMap = new Map<string, number>();
        visibleIds.forEach((vid, idx) => {
          const found = prev.find((i) => i.id === vid);
          orderMap.set(vid, found ? found.sort_order : idx + 1);
        });

        let aOrder = orderMap.get(id)!;
        let bOrder = orderMap.get(swapId)!;

        if (aOrder === bOrder) {
          const reindexed = new Map<string, number>();
          visibleIds.forEach((vid, idx) => reindexed.set(vid, (idx + 1) * 10));
          aOrder = reindexed.get(id)!;
          bOrder = reindexed.get(swapId)!;
          reindexed.set(id, bOrder);
          reindexed.set(swapId, aOrder);
          return prev.map((it) =>
            reindexed.has(it.id) ? { ...it, sort_order: reindexed.get(it.id)! } : it
          );
        }

        return prev.map((it) => {
          if (it.id === id) return { ...it, sort_order: bOrder };
          if (it.id === swapId) return { ...it, sort_order: aOrder };
          return it;
        });
      });
    },
    []
  );

  // Document CRUD
  const addDocument = useCallback(
    (data: Omit<ProjectDocument, 'id' | 'updated_at'>): ProjectDocument | null => {
      const safeUrl = sanitizeExternalUrl(data.url);
      const cleanTitle = data.title.trim();
      if (!safeUrl || !cleanTitle) return null;

      const newDoc: ProjectDocument = {
        ...data,
        id: generateId('doc'),
        title: cleanTitle,
        url: safeUrl,
        note: data.note.trim(),
        item_id: data.item_id || null,
        updated_at: new Date().toISOString(),
      };

      setDocuments((prev) => [newDoc, ...prev]);
      showToast(`Saved doc "${cleanTitle}"`);
      return newDoc;
    },
    [showToast]
  );

  const updateDocument = useCallback(
    (id: string, patch: Partial<Omit<ProjectDocument, 'id'>>): boolean => {
      if (patch.url !== undefined) {
        const safeUrl = sanitizeExternalUrl(patch.url);
        if (!safeUrl) return false;
        patch = { ...patch, url: safeUrl };
      }

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? {
                ...doc,
                ...patch,
                title: patch.title !== undefined ? patch.title.trim() : doc.title,
                note: patch.note !== undefined ? patch.note.trim() : doc.note,
                updated_at: new Date().toISOString(),
              }
            : doc
        )
      );
      return true;
    },
    []
  );

  const deleteDocument = useCallback(
    (id: string) => {
      setDocuments((prev) => {
        const target = prev.find((d) => d.id === id);
        if (target) {
          showToast(`Removed doc "${target.title}"`);
        }
        return prev.filter((d) => d.id !== id);
      });
    },
    [showToast]
  );

  const linkDocumentToItem = useCallback((docId: string, itemId: string | null) => {
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === docId
          ? { ...doc, item_id: itemId, updated_at: new Date().toISOString() }
          : doc
      )
    );
  }, []);

  // Project CRUD
  const addProject = useCallback(
    (name: string, shortCode: string) => {
      const cleanName = name.trim();
      const cleanCode = shortCode.trim().toUpperCase().slice(0, 6);
      if (!cleanName || !cleanCode) return;
      setProjects((prev) => [
        ...prev,
        { id: generateId('proj'), name: cleanName, short_code: cleanCode },
      ]);
      showToast(`Added project ${cleanCode}`);
    },
    [showToast]
  );

  const updateProject = useCallback((id: string, name: string, shortCode: string) => {
    const cleanName = name.trim();
    const cleanCode = shortCode.trim().toUpperCase().slice(0, 6);
    if (!cleanName || !cleanCode) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name: cleanName, short_code: cleanCode } : p))
    );
  }, []);

  const deleteProject = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      if (projects.length <= 1) {
        return { ok: false, error: 'Keep at least one active project.' };
      }
      const fallbackProject = projects.find((p) => p.id !== id);
      if (!fallbackProject) return { ok: false, error: 'Unable to delete project.' };

      setItems((prev) =>
        prev.map((item) =>
          item.project_id === id ? { ...item, project_id: fallbackProject.id } : item
        )
      );
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.project_id === id
            ? { ...doc, project_id: fallbackProject.id, item_id: null }
            : doc
        )
      );
      setProjects((prev) => prev.filter((p) => p.id !== id));
      showToast(`Removed project (reassigned records to ${fallbackProject.short_code})`);
      return { ok: true };
    },
    [projects, showToast]
  );

  // Trade CRUD
  const addTrade = useCallback(
    (name: string, color: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      setTrades((prev) => [
        ...prev,
        { id: generateId('trade'), name: cleanName, color: color || '#475569' },
      ]);
      showToast(`Added trade "${cleanName}"`);
    },
    [showToast]
  );

  const updateTrade = useCallback((id: string, name: string, color: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setTrades((prev) =>
      prev.map((t) => (t.id === id ? { ...t, name: cleanName, color: color || t.color } : t))
    );
  }, []);

  const deleteTrade = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      if (trades.length <= 1) {
        return { ok: false, error: 'Keep at least one trade.' };
      }
      const fallbackTrade = trades.find((t) => t.id !== id);
      if (!fallbackTrade) return { ok: false, error: 'Unable to delete trade.' };

      setItems((prev) =>
        prev.map((item) =>
          item.trade_id === id ? { ...item, trade_id: fallbackTrade.id } : item
        )
      );
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.trade_id === id ? { ...doc, trade_id: fallbackTrade.id } : doc
        )
      );
      setTrades((prev) => prev.filter((t) => t.id !== id));
      showToast(`Removed trade (reassigned records to ${fallbackTrade.name})`);
      return { ok: true };
    },
    [trades, showToast]
  );

  const exportJson = useCallback((): ExportPayload => {
    return {
      version: 2,
      exported_at: new Date().toISOString(),
      projects,
      trades,
      items,
      documents,
    };
  }, [projects, trades, items, documents]);

  const importJson = useCallback(
    (raw: unknown): { ok: boolean; error?: string } => {
      if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Invalid JSON file format.' };
      }
      const data = raw as Partial<ExportPayload>;
      if (
        !Array.isArray(data.projects) ||
        !Array.isArray(data.trades) ||
        !Array.isArray(data.items)
      ) {
        return {
          ok: false,
          error: 'JSON must include top-level "projects", "trades", and "items" arrays.',
        };
      }
      if (data.projects.length === 0 || data.trades.length === 0) {
        return {
          ok: false,
          error: 'Backup must include at least one project and one trade.',
        };
      }

      // Sanitize imported document links to block unsafe URI schemes
      const rawDocs = Array.isArray(data.documents) ? data.documents : [];
      const sanitizedDocs: ProjectDocument[] = [];
      for (const candidate of rawDocs) {
        if (!candidate || typeof candidate !== 'object') continue;
        const safeUrl = sanitizeExternalUrl(String(candidate.url ?? ''));
        if (!safeUrl) continue;
        const docType: DocType = DOC_TYPES.includes(candidate.doc_type as DocType)
          ? (candidate.doc_type as DocType)
          : 'Other';
        sanitizedDocs.push({
          id: String(candidate.id || generateId('doc')),
          project_id: String(candidate.project_id || data.projects[0].id),
          trade_id: String(candidate.trade_id || data.trades[0].id),
          item_id: candidate.item_id ? String(candidate.item_id) : null,
          title: String(candidate.title || 'Untitled Document').trim(),
          doc_type: docType,
          url: safeUrl,
          note: String(candidate.note ?? '').trim(),
          updated_at: String(candidate.updated_at || new Date().toISOString()),
        });
      }

      setProjects(data.projects);
      setTrades(data.trades);
      setItems(data.items);
      setDocuments(sanitizedDocs);
      try {
        localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
        localStorage.setItem(STORAGE_KEYS.DOCS_SEEDED, 'true');
      } catch {
        // ignore
      }
      showToast(
        `Restored ${data.items.length} items & ${sanitizedDocs.length} docs from backup`
      );
      return { ok: true };
    },
    [showToast]
  );

  const clearSampleData = useCallback(() => {
    setItems([]);
    setDocuments([]);
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      localStorage.setItem(STORAGE_KEYS.DOCS_SEEDED, 'true');
    } catch {
      // ignore
    }
    showToast('Cleared all items and documents');
  }, [showToast]);

  const reloadSampleData = useCallback(() => {
    setProjects(DEFAULT_PROJECTS);
    setTrades(DEFAULT_TRADES);
    setItems(createSampleItems());
    setDocuments(createSampleDocuments());
    try {
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      localStorage.setItem(STORAGE_KEYS.DOCS_SEEDED, 'true');
    } catch {
      // ignore
    }
    showToast('Loaded sample items and documents');
  }, [showToast]);

  const value: StoreContextValue = {
    projects,
    trades,
    items,
    documents,
    theme,
    toast,
    dismissToast,
    setTheme,
    addItem,
    updateItem,
    deleteItem,
    markItemDone,
    restoreItem,
    moveItemStatus,
    addToSchedulePlanned,
    setItemScheduledDate,
    reorderScheduleItem,
    addDocument,
    updateDocument,
    deleteDocument,
    linkDocumentToItem,
    addProject,
    updateProject,
    deleteProject,
    addTrade,
    updateTrade,
    deleteTrade,
    exportJson,
    importJson,
    clearSampleData,
    reloadSampleData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
