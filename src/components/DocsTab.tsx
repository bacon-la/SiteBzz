import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Filter,
  FolderOpen,
  Link2,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  DOC_TYPES,
  DocType,
  Project,
  ProjectDocument,
  ScheduleItem,
  ScopeItem,
  Trade,
} from '../types';
import { getDisplayHost, sanitizeExternalUrl } from '../utils/url';

interface DocsTabProps {
  documents: ProjectDocument[];
  trades: Trade[];
  tradeFilter: string;
  onChangeTradeFilter: (tradeId: string) => void;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  scheduleGroupMap: Map<string, ScheduleItem>;
  scopeMap: Map<string, ScopeItem>;
  onAddDoc: () => void;
  onEditDoc: (doc: ProjectDocument) => void;
  onOpenLinkedScheduleGroup: (group: ScheduleItem) => void;
  onOpenLinkedScopeItem: (scope: ScopeItem) => void;
}

const QUICK_DOC_TYPES: DocType[] = [
  'Contract',
  'Proposal',
  'Cost Sheet',
  'CO',
  'Plan/Spec',
  'Other',
];

export const DocsTab: React.FC<DocsTabProps> = ({
  documents,
  trades,
  tradeFilter,
  onChangeTradeFilter,
  projectMap,
  tradeMap,
  scheduleGroupMap,
  scopeMap,
  onAddDoc,
  onEditDoc,
  onOpenLinkedScheduleGroup,
  onOpenLinkedScopeItem,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState<DocType | 'ALL'>('ALL');

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents
      .filter((doc) => {
        if (docTypeFilter !== 'ALL' && doc.doc_type !== docTypeFilter) return false;
        if (!q) return true;
        const proj = projectMap.get(doc.project_id);
        const trade = tradeMap.get(doc.trade_id);
        const linkedGroup = doc.schedule_item_id
          ? scheduleGroupMap.get(doc.schedule_item_id)
          : null;
        const linkedScope = doc.scope_item_id
          ? scopeMap.get(doc.scope_item_id)
          : null;
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.note.toLowerCase().includes(q) ||
          doc.doc_type.toLowerCase().includes(q) ||
          doc.url.toLowerCase().includes(q) ||
          (proj?.name.toLowerCase().includes(q) ?? false) ||
          (proj?.short_code.toLowerCase().includes(q) ?? false) ||
          (trade?.name.toLowerCase().includes(q) ?? false) ||
          (linkedGroup?.title.toLowerCase().includes(q) ?? false) ||
          (linkedScope?.title.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [
    documents,
    docTypeFilter,
    searchQuery,
    projectMap,
    tradeMap,
    scheduleGroupMap,
    scopeMap,
  ]);

  return (
    <div className="space-y-2">
      {/* Compact Search + Trade + Add Bar */}
      <div className="space-y-1.5 px-2.5 pt-1 sm:px-0">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#42524a] dark:text-[#94a3b8]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search contracts, proposals, plans..."
              className="min-h-[38px] w-full rounded-lg border border-[#d1dad5] bg-white pl-8 pr-8 text-[15px] text-[#111a16] placeholder:text-[#42524a]/65 focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#42524a] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 sm:flex-none">
              <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#42524a] dark:text-[#94a3b8]" />
              <select
                aria-label="Filter docs by trade"
                value={tradeFilter}
                onChange={(e) => onChangeTradeFilter(e.target.value)}
                className={`min-h-[38px] w-full cursor-pointer rounded-lg border py-1.5 pl-7 pr-2.5 text-[13px] font-semibold transition-colors focus:border-[#80ad95] focus:outline-none focus:ring-2 focus:ring-[#80ad95] sm:w-36 ${
                  tradeFilter !== 'ALL'
                    ? 'border-[#80ad95] bg-[#80ad95]/15 text-[#111a16] dark:text-[#f8fafc]'
                    : 'border-[#d1dad5] bg-white text-[#111a16] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]'
                }`}
              >
                <option value="ALL">All Trades</option>
                {trades.map((trade) => (
                  <option key={trade.id} value={trade.id}>
                    {trade.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onAddDoc}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#80ad95] px-3 py-1.5 text-[13px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#80ad95]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Doc</span>
            </button>
          </div>
        </div>

        {/* Doc Type Quick Filter Pills */}
        <div
          className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5"
          role="group"
          aria-label="Filter by document type"
        >
          <button
            type="button"
            onClick={() => setDocTypeFilter('ALL')}
            className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-bold transition-colors ${
              docTypeFilter === 'ALL'
                ? 'bg-[#80ad95] text-[#0c1d14]'
                : 'border border-[#d1dad5] bg-white text-[#42524a] hover:bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            All
          </button>
          {QUICK_DOC_TYPES.filter((t) => DOC_TYPES.includes(t)).map((docType) => (
            <button
              key={docType}
              type="button"
              onClick={() => setDocTypeFilter(docType)}
              className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-bold transition-colors ${
                docTypeFilter === docType
                  ? 'bg-[#80ad95] text-[#0c1d14]'
                  : 'border border-[#d1dad5] bg-white text-[#42524a] hover:bg-[#f2f5f3] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
              }`}
            >
              {docType}
            </button>
          ))}
        </div>
      </div>

      {/* Dense Edge-to-Edge Document Rows */}
      {filteredDocs.length === 0 ? (
        <div className="border-y border-dashed border-[#d1dad5] bg-white px-4 py-10 text-center sm:rounded-lg sm:border dark:border-[#334155] dark:bg-[#1e293b]">
          <FileText className="mx-auto h-7 w-7 text-[#42524a] dark:text-[#94a3b8]" />
          <p className="mt-2 text-[16px] font-semibold text-[#111a16] dark:text-[#f8fafc]">
            No matching documents
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#42524a] dark:text-[#94a3b8]">
            Save tagged Drive, Dropbox, or OneDrive links for contracts, proposals, cost sheets, and plans.
          </p>
          <button
            type="button"
            onClick={onAddDoc}
            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#80ad95] px-4 py-2 text-[14px] font-bold text-[#0c1d14] transition-colors hover:bg-[#6d9b83]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add First Doc</span>
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#d1dad5] border-y border-[#d1dad5] bg-white sm:rounded-lg sm:border dark:divide-[#334155] dark:border-[#334155] dark:bg-[#1e293b]">
          {filteredDocs.map((doc) => {
            const project = projectMap.get(doc.project_id);
            const trade = tradeMap.get(doc.trade_id);
            const linkedGroup = doc.schedule_item_id
              ? scheduleGroupMap.get(doc.schedule_item_id) ?? null
              : null;
            const linkedScope = doc.scope_item_id
              ? scopeMap.get(doc.scope_item_id) ?? null
              : null;
            const safeUrl = sanitizeExternalUrl(doc.url);
            const hostLabel = safeUrl ? getDisplayHost(safeUrl) : 'Invalid URL';

            return (
              <article
                key={doc.id}
                className="flex items-start gap-2 px-2.5 py-2 transition-colors hover:bg-[#f2f5f3]/60 dark:hover:bg-[#0f172a]/35"
              >
                <div className="min-w-0 flex-1">
                  <a
                    href={safeUrl ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (!safeUrl) e.preventDefault();
                    }}
                    className="group block focus-visible:outline-none"
                  >
                    <div className="flex items-start gap-1.5">
                      <h3 className="text-[16px] font-semibold leading-tight text-[#111a16] group-hover:text-[#2e6c4a] dark:text-[#f8fafc] dark:group-hover:text-[#80ad95]">
                        {doc.title}
                      </h3>
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#42524a] group-hover:text-[#2e6c4a] dark:text-[#94a3b8] dark:group-hover:text-[#80ad95]" />
                    </div>

                    {/* Compact Single-Line Metadata */}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-[#42524a] dark:text-[#94a3b8]">
                      <span className="font-mono-tabular rounded bg-[#e8eeea] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#111a16] dark:bg-[#0f172a] dark:text-slate-200">
                        {project?.short_code ?? '—'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: trade?.color ?? '#475569' }}
                        />
                        <span>{trade?.name ?? 'General'}</span>
                      </span>
                      <span className="rounded border border-[#d1dad5] bg-[#f2f5f3] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#111a16] dark:border-[#334155] dark:bg-[#0f172a] dark:text-slate-200">
                        {doc.doc_type}
                      </span>
                      <span className="text-[12px] opacity-80">{hostLabel}</span>
                    </div>

                    {doc.note && (
                      <p className="mt-1 line-clamp-1 text-[13px] text-[#42524a] dark:text-[#94a3b8]">
                        {doc.note}
                      </p>
                    )}
                  </a>

                  {(linkedGroup || linkedScope) && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {linkedGroup && (
                        <button
                          type="button"
                          onClick={() => onOpenLinkedScheduleGroup(linkedGroup)}
                          className="inline-flex max-w-full items-center gap-1 text-left text-[13px] font-medium text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                        >
                          <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Group: {linkedGroup.title}</span>
                        </button>
                      )}
                      {linkedScope && (
                        <button
                          type="button"
                          onClick={() => onOpenLinkedScopeItem(linkedScope)}
                          className="inline-flex max-w-full items-center gap-1 text-left text-[13px] font-medium text-[#2e6c4a] hover:underline dark:text-[#80ad95]"
                        >
                          <Link2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Scope: {linkedScope.title}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onEditDoc(doc)}
                  aria-label={`Edit "${doc.title}"`}
                  className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#42524a] transition-colors hover:bg-[#e8eeea] hover:text-[#111a16] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
