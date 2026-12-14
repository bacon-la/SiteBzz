import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Filter,
  Link2,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { DOC_TYPES, DocType, Project, ProjectDocument, Trade, WorkItem } from '../types';
import { getDisplayHost, sanitizeExternalUrl } from '../utils/url';

interface DocsTabProps {
  documents: ProjectDocument[];
  trades: Trade[];
  tradeFilter: string;
  onChangeTradeFilter: (tradeId: string) => void;
  projectMap: Map<string, Project>;
  tradeMap: Map<string, Trade>;
  itemMap: Map<string, WorkItem>;
  onAddDoc: () => void;
  onEditDoc: (doc: ProjectDocument) => void;
  onOpenLinkedItem: (item: WorkItem) => void;
}

const QUICK_DOC_TYPES: DocType[] = ['Contract', 'Proposal', 'Cost Sheet', 'CO', 'Plan/Spec', 'Other'];

export const DocsTab: React.FC<DocsTabProps> = ({
  documents,
  trades,
  tradeFilter,
  onChangeTradeFilter,
  projectMap,
  tradeMap,
  itemMap,
  onAddDoc,
  onEditDoc,
  onOpenLinkedItem,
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
        const linkedItem = doc.item_id ? itemMap.get(doc.item_id) : null;
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.note.toLowerCase().includes(q) ||
          doc.doc_type.toLowerCase().includes(q) ||
          doc.url.toLowerCase().includes(q) ||
          (proj?.name.toLowerCase().includes(q) ?? false) ||
          (proj?.short_code.toLowerCase().includes(q) ?? false) ||
          (trade?.name.toLowerCase().includes(q) ?? false) ||
          (linkedItem?.title.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [documents, docTypeFilter, searchQuery, projectMap, tradeMap, itemMap]);

  return (
    <div className="space-y-4">
      {/* Top Action + Search + Trade Filter Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#94a3b8]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search contracts, proposals, cost sheets, or notes..."
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc] dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Inline Trade Filter + Add Doc CTA */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#94a3b8]" />
            <select
              aria-label="Filter docs by trade"
              value={tradeFilter}
              onChange={(e) => onChangeTradeFilter(e.target.value)}
              className={`min-h-[42px] w-full cursor-pointer rounded-xl border py-2 pl-8 pr-3 text-xs font-semibold transition-colors focus:border-[#36784a] focus:outline-none focus:ring-2 focus:ring-[#36784a] sm:w-40 ${
                tradeFilter !== 'ALL'
                  ? 'border-[#36784a] bg-[#36784a]/15 text-slate-900 dark:text-[#f8fafc]'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#f8fafc]'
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
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#36784a] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Doc</span>
          </button>
        </div>
      </div>

      {/* Doc Type Quick Filter Pills */}
      <div
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
        role="group"
        aria-label="Filter by document type"
      >
        <button
          type="button"
          onClick={() => setDocTypeFilter('ALL')}
          className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
            docTypeFilter === 'ALL'
              ? 'bg-[#36784a] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
          }`}
        >
          All
        </button>
        {QUICK_DOC_TYPES.filter((t) => DOC_TYPES.includes(t)).map((docType) => (
          <button
            key={docType}
            type="button"
            onClick={() => setDocTypeFilter(docType)}
            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
              docTypeFilter === docType
                ? 'bg-[#36784a] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#334155] dark:bg-[#1e293b] dark:text-[#94a3b8] dark:hover:text-[#f8fafc]'
            }`}
          >
            {docType}
          </button>
        ))}
      </div>

      {/* Document Cards Grid */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#334155] dark:bg-[#1e293b]">
          <FileText className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
          <p className="mt-2.5 text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
            No matching documents
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-[#94a3b8]">
            Save tagged Google Drive, Dropbox, or OneDrive links for contracts, proposals, cost sheets, and plans.
          </p>
          <button
            type="button"
            onClick={onAddDoc}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#36784a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c633d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a]"
          >
            <Plus className="h-4 w-4" />
            <span>Add First Doc</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredDocs.map((doc) => {
            const project = projectMap.get(doc.project_id);
            const trade = tradeMap.get(doc.trade_id);
            const linkedItem = doc.item_id ? itemMap.get(doc.item_id) : null;
            const safeUrl = sanitizeExternalUrl(doc.url);
            const hostLabel = safeUrl ? getDisplayHost(safeUrl) : 'Invalid URL';

            return (
              <article
                key={doc.id}
                className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-[#334155] dark:bg-[#1e293b] dark:hover:border-slate-600"
              >
                {/* Tappable Main Link Area */}
                <a
                  href={safeUrl ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (!safeUrl) e.preventDefault();
                  }}
                  className="block flex-1 p-3.5 pr-12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#36784a] rounded-xl"
                >
                  {/* Top Metadata Row: Project badge, Trade color pill, Doc Type tag */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-mono-tabular rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-[#0f172a] dark:text-slate-200">
                      {project?.short_code ?? '—'}
                    </span>

                    <span
                      style={{ backgroundColor: trade?.color ?? '#475569' }}
                      className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                    >
                      {trade?.name ?? 'General'}
                    </span>

                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#94a3b8]">
                      {doc.doc_type}
                    </span>
                  </div>

                  {/* Title + External Link Affordance */}
                  <div className="mt-2 flex items-start gap-1.5">
                    <h3 className="text-[15px] font-semibold leading-snug text-slate-900 group-hover:text-[#36784a] dark:text-[#f8fafc] dark:group-hover:text-emerald-300">
                      {doc.title}
                    </h3>
                    <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#36784a] dark:text-[#94a3b8] dark:group-hover:text-emerald-300" />
                  </div>

                  {/* Note */}
                  {doc.note && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-[#94a3b8]">
                      {doc.note}
                    </p>
                  )}

                  {/* Host domain hint */}
                  <div className="mt-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {hostLabel}
                  </div>
                </a>

                {/* Edit Button (top-right, stops link propagation) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditDoc(doc);
                  }}
                  aria-label={`Edit "${doc.title}"`}
                  className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36784a] dark:text-[#94a3b8] dark:hover:bg-[#0f172a] dark:hover:text-white"
                >
                  <Pencil className="h-4 w-4" />
                </button>

                {/* Optional Linked Item Strip */}
                {linkedItem && (
                  <div className="border-t border-slate-100 px-3.5 py-2 dark:border-[#334155]/70">
                    <button
                      type="button"
                      onClick={() => onOpenLinkedItem(linkedItem)}
                      className="flex w-full items-center gap-1.5 text-left text-xs text-slate-500 transition-colors hover:text-[#36784a] dark:text-[#94a3b8] dark:hover:text-emerald-300"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-medium">
                        Linked: {linkedItem.title}
                      </span>
                      <span className="ml-auto shrink-0 text-[11px] opacity-75">
                        {linkedItem.status}
                      </span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
