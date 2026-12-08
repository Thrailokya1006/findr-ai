import { Lock, Plus, Trash2 } from 'lucide-react';
import type { VerificationQuestionDraft } from '../lib/verificationWorkflow';

interface VerificationQuestionsEditorProps {
  drafts: VerificationQuestionDraft[];
  idPrefix: string;
  disabled?: boolean;
  error?: string | null;
  onChange: (next: VerificationQuestionDraft[]) => void;
}

export function VerificationQuestionsEditor({
  drafts,
  idPrefix,
  disabled = false,
  error = null,
  onChange,
}: VerificationQuestionsEditorProps) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-white">
              Private Ownership Verification Questions (Optional, up to 5)
            </p>
            <p className="text-[11px] text-slate-400">
              Prompts are shown to claimants; expected answers are stored separately in
              privateVerifications and never exposed publicly.
            </p>
          </div>
        </div>

        {drafts.length < 5 ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onChange([
                ...drafts,
                {
                  id: `vq-${String(drafts.length + 1)}`,
                  prompt: '',
                  hint: '',
                  expectedAnswer: '',
                },
              ]);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Question</span>
          </button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      ) : null}

      {drafts.map((draft, index) => (
        <div
          key={draft.id}
          className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">
              Verification Question {index + 1}
            </span>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Remove verification question ${String(index + 1)}`}
              onClick={() => {
                onChange(drafts.filter((_, i) => i !== index));
              }}
              className="text-slate-400 hover:text-rose-300 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-prompt-${draft.id}`}
              className="block text-[11px] text-slate-300"
            >
              Question prompt (visible to claimant)
            </label>
            <input
              id={`${idPrefix}-prompt-${draft.id}`}
              type="text"
              disabled={disabled}
              value={draft.prompt}
              onChange={(event) => {
                const next = [...drafts];
                const cur = next[index];
                if (cur) {
                  next[index] = { ...cur, prompt: event.target.value };
                  onChange(next);
                }
              }}
              placeholder="e.g. What keychain or sticker is attached inside the pocket?"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${idPrefix}-answer-${draft.id}`}
                className="block text-[11px] text-amber-200"
              >
                Private expected answer (never public)
              </label>
              <input
                id={`${idPrefix}-answer-${draft.id}`}
                type="password"
                autoComplete="off"
                disabled={disabled}
                value={draft.expectedAnswer}
                onChange={(event) => {
                  const next = [...drafts];
                  const cur = next[index];
                  if (cur) {
                    next[index] = { ...cur, expectedAnswer: event.target.value };
                    onChange(next);
                  }
                }}
                placeholder="Stored only in privateVerifications"
                className="mt-1 w-full rounded-lg border border-amber-500/30 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-hint-${draft.id}`}
                className="block text-[11px] text-slate-300"
              >
                Optional hint
              </label>
              <input
                id={`${idPrefix}-hint-${draft.id}`}
                type="text"
                disabled={disabled}
                value={draft.hint}
                onChange={(event) => {
                  const next = [...drafts];
                  const cur = next[index];
                  if (cur) {
                    next[index] = { ...cur, hint: event.target.value };
                    onChange(next);
                  }
                }}
                placeholder="e.g. Inside front zip pocket"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
