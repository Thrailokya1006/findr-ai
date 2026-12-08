import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import { ITEM_CATEGORY_LABELS } from '../config/scoring';
import type { ExtractedCharacteristics, ItemCategory } from '../types';
import { VALID_CATEGORIES, normalizeCsvTokens } from '../utils/validation';

interface AiCharacteristicsReviewProps {
  characteristics: ExtractedCharacteristics;
  fromCache?: boolean;
  onChange: (next: ExtractedCharacteristics) => void;
  onApplyToForm?: (characteristics: ExtractedCharacteristics) => void;
}

function parseListInput(raw: string, maxItems: number): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

export function AiCharacteristicsReview({
  characteristics,
  fromCache = false,
  onChange,
  onApplyToForm,
}: AiCharacteristicsReviewProps) {
  return (
    <section
      aria-label="Review extracted AI item attributes"
      className="space-y-4 rounded-xl border border-emerald-500/30 bg-slate-950/80 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            Review &amp; Edit Extracted Attributes
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 capitalize text-slate-300">
            Confidence: {characteristics.analysisConfidence}
          </span>
          {fromCache ? (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
              Cached for unchanged image
            </span>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-slate-300">{characteristics.confidenceNote}</p>

      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-white">
            Image appearance: {characteristics.imageOrigin.replace(/_/g, ' ')}
          </p>
          <p className="mt-0.5 text-amber-200/90">{characteristics.imageOriginNote}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="ai-review-category"
            className="block text-[11px] font-medium text-slate-300"
          >
            Extracted category
          </label>
          <select
            id="ai-review-category"
            value={characteristics.likelyCategory}
            onChange={(event) => {
              onChange({
                ...characteristics,
                likelyCategory: event.target.value as ItemCategory | 'unknown',
              });
            }}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
          >
            <option value="unknown">Unknown</option>
            {VALID_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {ITEM_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="ai-review-brand"
            className="block text-[11px] font-medium text-slate-300"
          >
            Brand or visible text
          </label>
          <input
            id="ai-review-brand"
            type="text"
            value={characteristics.brandOrText ?? ''}
            onChange={(event) => {
              const trimmed = event.target.value.trim();
              onChange({
                ...characteristics,
                brandOrText: trimmed ? event.target.value : null,
              });
            }}
            placeholder="None identified"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="ai-review-colors"
            className="block text-[11px] font-medium text-slate-300"
          >
            Colors (comma-separated)
          </label>
          <input
            id="ai-review-colors"
            type="text"
            value={characteristics.colors.join(', ')}
            onChange={(event) => {
              onChange({
                ...characteristics,
                colors: normalizeCsvTokens(event.target.value, 6),
              });
            }}
            placeholder="e.g. black, silver"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="ai-review-material"
            className="block text-[11px] font-medium text-slate-300"
          >
            Material
          </label>
          <input
            id="ai-review-material"
            type="text"
            value={characteristics.material ?? ''}
            onChange={(event) => {
              onChange({
                ...characteristics,
                material: event.target.value.trim() ? event.target.value : null,
              });
            }}
            placeholder="e.g. matte plastic, leather"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="ai-review-shape"
            className="block text-[11px] font-medium text-slate-300"
          >
            Shape / form
          </label>
          <input
            id="ai-review-shape"
            type="text"
            value={characteristics.shape ?? ''}
            onChange={(event) => {
              onChange({
                ...characteristics,
                shape: event.target.value.trim() ? event.target.value : null,
              });
            }}
            placeholder="e.g. rectangular bifold"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="ai-review-marks"
            className="block text-[11px] font-medium text-slate-300"
          >
            Distinctive marks (comma-separated)
          </label>
          <input
            id="ai-review-marks"
            type="text"
            value={characteristics.distinctiveMarks.join(', ')}
            onChange={(event) => {
              onChange({
                ...characteristics,
                distinctiveMarks: parseListInput(event.target.value, 8),
              });
            }}
            placeholder="e.g. lightning sticker, scuff on corner"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="ai-review-accessories"
            className="block text-[11px] font-medium text-slate-300"
          >
            Accessories (comma-separated)
          </label>
          <input
            id="ai-review-accessories"
            type="text"
            value={characteristics.accessories.join(', ')}
            onChange={(event) => {
              onChange({
                ...characteristics,
                accessories: parseListInput(event.target.value, 8),
              });
            }}
            placeholder="e.g. hard zip case, USB-C cable"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="ai-review-tags"
            className="block text-[11px] font-medium text-slate-300"
          >
            Search keywords (comma-separated)
          </label>
          <input
            id="ai-review-tags"
            type="text"
            value={characteristics.tags.join(', ')}
            onChange={(event) => {
              onChange({
                ...characteristics,
                tags: normalizeCsvTokens(event.target.value, 10),
              });
            }}
            placeholder="e.g. headphones, sony, case"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>
      </div>

      {onApplyToForm ? (
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-3">
          <p className="text-[11px] text-slate-400">
            Reviewed AI attributes will be saved with this report.
          </p>
          <button
            type="button"
            onClick={() => {
              onApplyToForm(characteristics);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Apply Reviewed Clues to Report Fields</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
