import { RotateCcw, Search } from 'lucide-react';
import { ITEM_CATEGORY_LABELS } from '../config/scoring';
import type { ItemCategory, ReportType, SearchFilters } from '../types';
import { VALID_CATEGORIES } from '../utils/validation';

interface FilterBarProps {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
}

export function FilterBar({ filters, onChange, onReset }: FilterBarProps) {
  return (
    <section
      aria-label="Filter reports"
      className="rounded-2xl border border-slate-800 bg-[#0d1424] p-4 sm:p-5"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label
            htmlFor="filter-keyword"
            className="block text-xs font-medium text-slate-300"
          >
            Keyword search
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <input
              id="filter-keyword"
              type="search"
              value={filters.query}
              onChange={(event) => {
                onChange({ ...filters, query: event.target.value });
              }}
              placeholder="Title, brand, color, tag..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pr-3 pl-9 text-sm text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="filter-type"
            className="block text-xs font-medium text-slate-300"
          >
            Report type
          </label>
          <select
            id="filter-type"
            value={filters.type}
            onChange={(event) => {
              onChange({
                ...filters,
                type: event.target.value as ReportType | 'all',
              });
            }}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="all">All types</option>
            <option value="lost">Lost items</option>
            <option value="found">Found items</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-category"
            className="block text-xs font-medium text-slate-300"
          >
            Category
          </label>
          <select
            id="filter-category"
            value={filters.category}
            onChange={(event) => {
              onChange({
                ...filters,
                category: event.target.value as ItemCategory | 'all',
              });
            }}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="all">All categories</option>
            {VALID_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {ITEM_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-location"
            className="block text-xs font-medium text-slate-300"
          >
            Location
          </label>
          <input
            id="filter-location"
            type="text"
            value={filters.location}
            onChange={(event) => {
              onChange({ ...filters, location: event.target.value });
            }}
            placeholder="e.g. Central Library"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-800/80 pt-3">
        <div className="flex items-center gap-2">
          <label htmlFor="filter-date-from" className="text-xs text-slate-400">
            From
          </label>
          <input
            id="filter-date-from"
            type="date"
            value={filters.dateFrom}
            onChange={(event) => {
              onChange({ ...filters, dateFrom: event.target.value });
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="filter-date-to" className="text-xs text-slate-400">
            To
          </label>
          <input
            id="filter-date-to"
            type="date"
            value={filters.dateTo}
            onChange={(event) => {
              onChange({ ...filters, dateTo: event.target.value });
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={filters.includeReturned}
            onChange={(event) => {
              onChange({ ...filters, includeReturned: event.target.checked });
            }}
            className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
          />
          <span>Include returned items</span>
        </label>
      </div>
    </section>
  );
}
