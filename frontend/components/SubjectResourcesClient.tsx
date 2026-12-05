'use client';

import { useState } from 'react';
import { api } from '../lib/api';
import { PaginationMeta, Resource, ResourceType } from '../types';
import { RESOURCE_TYPES } from '../lib/resourceMeta';
import ResourceCard from './ResourceCard';

interface SubjectResourcesClientProps {
  subjectId: string;
  initialResources: Resource[];
  initialPagination?: PaginationMeta;
}

export default function SubjectResourcesClient({
  subjectId,
  initialResources,
  initialPagination,
}: SubjectResourcesClientProps) {
  const [resources, setResources] = useState<Resource[]>(initialResources);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>(initialPagination);
  const [activeCategory, setActiveCategory] = useState<'ALL' | ResourceType>('ALL');
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const handleLoadMore = async () => {
    if (!pagination?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError(null);

    try {
      const res = await api.getSubjectResources(subjectId, {
        cursor: pagination.nextCursor,
        limit: pagination.limit || 20,
      });

      if (res.success && res.data) {
        setResources((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const uniqueNext = res.data!.filter((r) => !existingIds.has(r.id));
          return [...prev, ...uniqueNext];
        });
        setPagination(res.pagination);
      } else {
        setLoadError(res.message || 'Unable to load additional resources.');
      }
    } catch {
      setLoadError('Connection failed while loading more resources.');
    } finally {
      setLoadingMore(false);
    }
  };

  const countByType = (type: ResourceType) =>
    resources.filter((r) => r.type === type).length;

  const filteredResources =
    activeCategory === 'ALL'
      ? resources
      : resources.filter((r) => r.type === activeCategory);

  const populatedSections = RESOURCE_TYPES.map((rt) => ({
    ...rt,
    items: resources.filter((r) => r.type === rt.key),
  })).filter((sec) => sec.items.length > 0);

  return (
    <div className="space-y-6 flex-1">
      {/* Category Filter Tabs (Horizontal Scrollable on Mobile, Clean Rail on Desktop) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setActiveCategory('ALL')}
          className={`shrink-0 h-9 px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
            activeCategory === 'ALL'
              ? 'bg-indigo-600 text-white border-indigo-500'
              : 'bg-[#0f1623] text-slate-300 border-slate-800 hover:border-slate-700'
          }`}
        >
          All ({resources.length})
        </button>

        {RESOURCE_TYPES.map((rt) => {
          const count = countByType(rt.key);
          return (
            <button
              key={rt.key}
              type="button"
              onClick={() => setActiveCategory(rt.key)}
              className={`shrink-0 h-9 px-3.5 rounded-xl text-xs font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                activeCategory === rt.key
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-[#0f1623] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${rt.dotClass}`} />
              <span>{rt.shortLabel}</span>
              <span className="font-mono text-[11px] opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredResources.length === 0 ? (
        <div className="rounded-2xl bg-[#0f1623] border border-dashed border-slate-800 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-200">
            {activeCategory === 'ALL'
              ? 'No materials uploaded for this subject yet.'
              : RESOURCE_TYPES.find((r) => r.key === activeCategory)?.emptyMsg}
          </p>
          {activeCategory !== 'ALL' && resources.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveCategory('ALL')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              Show all {resources.length} materials
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Compact Flat List (Zero wasted space from empty group headers) */}
          <div className="md:hidden space-y-2">
            {filteredResources.map((resource) => (
              <ResourceCard key={resource.id} resource={resource} variant="compact" />
            ))}
          </div>

          {/* Desktop Grouped Sections (when ALL) or Clean 3-Col Grid (when filtered) */}
          <div className="hidden md:block space-y-10">
            {activeCategory === 'ALL' ? (
              populatedSections.map((section) => (
                <div key={section.key} className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                    <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2.5">
                      <span className={`w-2 h-2 rounded-full ${section.dotClass}`} />
                      {section.sectionTitle}
                    </h2>
                    <span className="text-xs font-mono text-slate-400">
                      {section.items.length} {section.items.length === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    {section.items.map((resource) => (
                      <ResourceCard key={resource.id} resource={resource} />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredResources.map((resource) => (
                  <ResourceCard key={resource.id} resource={resource} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Cursor Pagination Load More Trigger */}
      {pagination?.hasMore && (
        <div className="pt-4 flex flex-col items-center gap-2.5">
          {loadError && <p className="text-xs text-rose-400">{loadError}</p>}
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="min-h-[44px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loadingMore
              ? 'Loading more materials...'
              : `Load More Materials (${resources.length} of ${pagination.total})`}
          </button>
        </div>
      )}
    </div>
  );
}
