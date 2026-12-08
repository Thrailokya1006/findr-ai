import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { ITEM_CATEGORY_LABELS, UPLOAD_CONSTRAINTS } from '../config/scoring';
import {
  validateFinderQuestions,
  type VerificationQuestionDraft,
} from '../lib/verificationWorkflow';
import {
  analyzeItemWithGemini,
  GeminiServiceError,
  type AnalyzeItemInput,
  type GeminiAnalysisResult,
} from '../services/geminiService';
import type {
  ExtractedCharacteristics,
  ItemReport,
  ReportType,
  VerificationQuestionSecret,
} from '../types';
import {
  VALID_CATEGORIES,
  validateImageFile,
  validateReportForm,
  type ReportFormValues,
  type ReportValidationErrors,
  type ValidatedReportPayload,
} from '../utils/validation';
import { AiCharacteristicsReview } from './AiCharacteristicsReview';
import { VerificationQuestionsEditor } from './VerificationQuestionsEditor';

interface ReportFormProps {
  reportType: ReportType;
  disabled?: boolean;
  onSubmitReport: (
    payload: ValidatedReportPayload,
    imageFile: File | null,
    submissionToken: string,
    privateQuestions?: VerificationQuestionSecret[],
  ) => Promise<ItemReport>;
  onAnalyzeImage?: (input: AnalyzeItemInput) => Promise<GeminiAnalysisResult>;
  onViewDashboard?: () => void;
  onViewMatches?: (createdReportId: string) => void;
}

function createInitialValues(reportType: ReportType): ReportFormValues {
  return {
    type: reportType,
    title: '',
    description: '',
    category: 'other',
    locationText: '',
    eventDate: new Date().toISOString().slice(0, 10),
    colorsText: '',
    brand: '',
    tagsText: '',
  };
}

function generateSubmissionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `report-${String(Date.now())}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ReportForm({
  reportType,
  disabled = false,
  onSubmitReport,
  onAnalyzeImage = analyzeItemWithGemini,
  onViewDashboard,
  onViewMatches,
}: ReportFormProps) {
  const [values, setValues] = useState<ReportFormValues>(() =>
    createInitialValues(reportType),
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errors, setErrors] = useState<ReportValidationErrors>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdReport, setCreatedReport] = useState<ItemReport | null>(null);

  // Gemini AI analysis state
  const [aiAnalyzing, setAiAnalyzing] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState<boolean>(false);
  const [aiCharacteristics, setAiCharacteristics] =
    useState<ExtractedCharacteristics | null>(null);
  const [aiFromCache, setAiFromCache] = useState<boolean>(false);
  const [aiAppliedNotice, setAiAppliedNotice] = useState<string | null>(null);
  const [questionDrafts, setQuestionDrafts] = useState<VerificationQuestionDraft[]>([]);
  const [questionError, setQuestionError] = useState<string | null>(null);

  // Synchronous submission lock + idempotency key to prevent duplicate clicks
  const submitLockRef = useRef<boolean>(false);
  const submissionTokenRef = useRef<string>(generateSubmissionToken());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastAnalyzedSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    setValues(createInitialValues(reportType));
    setErrors({});
    setSubmitError(null);
    setCreatedReport(null);
    setAiError(null);
    setAiNotConfigured(false);
    setAiCharacteristics(null);
    setAiFromCache(false);
    setAiAppliedNotice(null);
    setQuestionDrafts([]);
    setQuestionError(null);
    lastAnalyzedSignatureRef.current = null;
    submissionTokenRef.current = generateSubmissionToken();
  }, [reportType]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleImageSelection = (file: File | null) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    if (!file) {
      setImageFile(null);
      setErrors((prev) => ({ ...prev, image: undefined }));
      setAiCharacteristics(null);
      setAiError(null);
      setAiNotConfigured(false);
      setAiAppliedNotice(null);
      lastAnalyzedSignatureRef.current = null;
      return;
    }

    const fileError = validateImageFile(file);
    if (fileError) {
      setImageFile(null);
      setErrors((prev) => ({ ...prev, image: fileError }));
      return;
    }

    setImageFile(file);
    setErrors((prev) => ({ ...prev, image: undefined }));
    setAiCharacteristics(null);
    setAiError(null);
    setAiNotConfigured(false);
    setAiAppliedNotice(null);
    lastAnalyzedSignatureRef.current = null;
    if (typeof URL.createObjectURL === 'function') {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const currentAnalysisSignature = imageFile
    ? `${imageFile.name}:${String(imageFile.size)}:${String(imageFile.lastModified)}:${values.description.trim()}`
    : null;

  const isUnchangedAnalyzedImage =
    Boolean(aiCharacteristics) &&
    currentAnalysisSignature !== null &&
    currentAnalysisSignature === lastAnalyzedSignatureRef.current;

  const handleAnalyzeWithGemini = async () => {
    if (!imageFile || aiAnalyzing || disabled) {
      return;
    }

    if (isUnchangedAnalyzedImage) {
      return;
    }

    setAiAnalyzing(true);
    setAiError(null);
    setAiNotConfigured(false);
    setAiAppliedNotice(null);

    try {
      const result = await onAnalyzeImage({
        imageFile,
        description: values.description,
      });
      setAiCharacteristics(result.characteristics);
      setAiFromCache(result.fromCache);
      lastAnalyzedSignatureRef.current = currentAnalysisSignature;
    } catch (error) {
      if (error instanceof GeminiServiceError && error.code === 'NOT_CONFIGURED') {
        setAiNotConfigured(true);
        setAiError(error.message);
      } else {
        setAiError(
          error instanceof Error
            ? error.message
            : 'Unable to analyze image with Gemini. Please retry.',
        );
      }
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleApplyAiToForm = (reviewed: ExtractedCharacteristics) => {
    setValues((prev) => ({
      ...prev,
      category:
        reviewed.likelyCategory !== 'unknown' ? reviewed.likelyCategory : prev.category,
      colorsText:
        reviewed.colors.length > 0 ? reviewed.colors.join(', ') : prev.colorsText,
      brand: reviewed.brandOrText ?? prev.brand,
      tagsText: reviewed.tags.length > 0 ? reviewed.tags.join(', ') : prev.tagsText,
    }));
    setAiAppliedNotice('Reviewed attributes applied to report fields below.');
  };

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (disabled || submitLockRef.current) {
      return;
    }

    const result = validateReportForm(values, imageFile);
    if (!result.valid || !result.payload) {
      setErrors(result.errors);
      setSubmitError('Please fix the highlighted fields before submitting.');
      return;
    }

    const questionValidation = isLost
      ? { valid: true, error: null, questions: [] }
      : validateFinderQuestions(questionDrafts);

    if (!questionValidation.valid) {
      setQuestionError(questionValidation.error);
      setSubmitError(
        questionValidation.error ??
          'Please fix the private verification questions before submitting.',
      );
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setErrors({});
    setQuestionError(null);
    setSubmitError(null);

    try {
      const saved = await onSubmitReport(
        {
          ...result.payload,
          aiCharacteristics,
        },
        imageFile,
        submissionTokenRef.current,
        questionValidation.questions,
      );
      setCreatedReport(saved);
      setValues(createInitialValues(reportType));
      setImageFile(null);
      setAiCharacteristics(null);
      setAiError(null);
      setAiNotConfigured(false);
      setAiAppliedNotice(null);
      // Clear private expected answers immediately from component memory
      setQuestionDrafts([]);
      setQuestionError(null);
      lastAnalyzedSignatureRef.current = null;
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      submissionTokenRef.current = generateSubmissionToken();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to save report. Please try again.';
      setSubmitError(message);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const isLost = reportType === 'lost';
  const maxMb = Math.round(UPLOAD_CONSTRAINTS.maxFileSizeBytes / (1024 * 1024));

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      noValidate
      className="space-y-5 rounded-2xl border border-slate-800 bg-[#0d1424] p-6"
    >
      {createdReport ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-white">
                {isLost ? 'Lost' : 'Found'} item report saved
              </p>
              <p className="text-xs text-emerald-200/90">
                Case “{createdReport.title}” is now stored in Firestore.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {onViewMatches ? (
              <button
                type="button"
                onClick={() => {
                  onViewMatches(createdReport.id);
                }}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Find Potential Matches
              </button>
            ) : null}
            {onViewDashboard ? (
              <button
                type="button"
                onClick={onViewDashboard}
                className="rounded-lg border border-emerald-500/40 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-slate-800"
              >
                View on Dashboard
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
            aria-hidden="true"
          />
          <span>{submitError}</span>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="report-title"
            className="block text-xs font-medium text-slate-200"
          >
            Item title <span className="text-rose-400">*</span>
          </label>
          <input
            id="report-title"
            name="title"
            type="text"
            required
            disabled={disabled || isSubmitting}
            value={values.title}
            onChange={(event) => {
              setValues({ ...values, title: event.target.value });
            }}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'report-title-error' : undefined}
            placeholder={
              isLost
                ? 'e.g. Matte Black Sony WH-1000XM5 Headphones'
                : 'e.g. Brown Leather Wallet with Brass Zip'
            }
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-60"
          />
          {errors.title ? (
            <p
              id="report-title-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.title}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-category"
            className="block text-xs font-medium text-slate-200"
          >
            Category <span className="text-rose-400">*</span>
          </label>
          <select
            id="report-category"
            name="category"
            disabled={disabled || isSubmitting}
            value={values.category}
            onChange={(event) => {
              setValues({
                ...values,
                category: event.target.value as ReportFormValues['category'],
              });
            }}
            aria-invalid={Boolean(errors.category)}
            aria-describedby={errors.category ? 'report-category-error' : undefined}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white disabled:opacity-60"
          >
            {VALID_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {ITEM_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
          {errors.category ? (
            <p
              id="report-category-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.category}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-date"
            className="block text-xs font-medium text-slate-200"
          >
            Date {isLost ? 'lost' : 'found'} <span className="text-rose-400">*</span>
          </label>
          <input
            id="report-date"
            name="eventDate"
            type="date"
            required
            disabled={disabled || isSubmitting}
            value={values.eventDate}
            onChange={(event) => {
              setValues({ ...values, eventDate: event.target.value });
            }}
            aria-invalid={Boolean(errors.eventDate)}
            aria-describedby={errors.eventDate ? 'report-date-error' : undefined}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white disabled:opacity-60"
          />
          {errors.eventDate ? (
            <p id="report-date-error" role="alert" className="mt-1 text-xs text-rose-400">
              {errors.eventDate}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-location"
            className="block text-xs font-medium text-slate-200"
          >
            Location <span className="text-rose-400">*</span>
          </label>
          <input
            id="report-location"
            name="locationText"
            type="text"
            required
            disabled={disabled || isSubmitting}
            value={values.locationText}
            onChange={(event) => {
              setValues({ ...values, locationText: event.target.value });
            }}
            aria-invalid={Boolean(errors.locationText)}
            aria-describedby={errors.locationText ? 'report-location-error' : undefined}
            placeholder="e.g. Science Building, 2nd Floor Lounge"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-60"
          />
          {errors.locationText ? (
            <p
              id="report-location-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.locationText}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-brand"
            className="block text-xs font-medium text-slate-200"
          >
            Brand or visible label (optional)
          </label>
          <input
            id="report-brand"
            name="brand"
            type="text"
            disabled={disabled || isSubmitting}
            value={values.brand}
            onChange={(event) => {
              setValues({ ...values, brand: event.target.value });
            }}
            aria-invalid={Boolean(errors.brand)}
            aria-describedby={errors.brand ? 'report-brand-error' : undefined}
            placeholder="e.g. Sony, Apple, Herschel"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-60"
          />
          {errors.brand ? (
            <p
              id="report-brand-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.brand}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-colors"
            className="block text-xs font-medium text-slate-200"
          >
            Colors (comma-separated, optional)
          </label>
          <input
            id="report-colors"
            name="colorsText"
            type="text"
            disabled={disabled || isSubmitting}
            value={values.colorsText}
            onChange={(event) => {
              setValues({ ...values, colorsText: event.target.value });
            }}
            aria-invalid={Boolean(errors.colorsText)}
            aria-describedby={errors.colorsText ? 'report-colors-error' : undefined}
            placeholder="e.g. black, silver"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-60"
          />
          {errors.colorsText ? (
            <p
              id="report-colors-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.colorsText}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-tags"
            className="block text-xs font-medium text-slate-200"
          >
            Tags (comma-separated, optional)
          </label>
          <input
            id="report-tags"
            name="tagsText"
            type="text"
            disabled={disabled || isSubmitting}
            value={values.tagsText}
            onChange={(event) => {
              setValues({ ...values, tagsText: event.target.value });
            }}
            aria-invalid={Boolean(errors.tagsText)}
            aria-describedby={errors.tagsText ? 'report-tags-error' : undefined}
            placeholder="e.g. sticker, case, keychain"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-60"
          />
          {errors.tagsText ? (
            <p id="report-tags-error" role="alert" className="mt-1 text-xs text-rose-400">
              {errors.tagsText}
            </p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="report-description"
            className="block text-xs font-medium text-slate-200"
          >
            Detailed description <span className="text-rose-400">*</span>
          </label>
          <textarea
            id="report-description"
            name="description"
            rows={4}
            required
            disabled={disabled || isSubmitting}
            value={values.description}
            onChange={(event) => {
              setValues({ ...values, description: event.target.value });
            }}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={
              errors.description ? 'report-description-error' : 'report-description-hint'
            }
            placeholder="Describe shape, condition, scratches, stickers, or accessories. Do not include private verification answers or sensitive personal contact details here."
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-60"
          />
          <p id="report-description-hint" className="mt-1 text-[11px] text-slate-400">
            Public listing notice: keep private ownership secrets out of public
            descriptions.
          </p>
          {errors.description ? (
            <p
              id="report-description-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.description}
            </p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="report-image"
            className="block text-xs font-medium text-slate-200"
          >
            Item image (JPEG, PNG, or WebP up to {maxMb} MB)
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <label
              className={
                disabled || isSubmitting
                  ? 'inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-400 opacity-60'
                  : 'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800'
              }
            >
              <Upload className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>{imageFile ? 'Replace image' : 'Choose image'}</span>
              <input
                ref={fileInputRef}
                id="report-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={disabled || isSubmitting}
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  handleImageSelection(selected);
                }}
                aria-invalid={Boolean(errors.image)}
                aria-describedby={errors.image ? 'report-image-error' : undefined}
                className="sr-only"
              />
            </label>

            {imageFile ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300">
                <span>{imageFile.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    handleImageSelection(null);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }}
                  aria-label="Remove selected image"
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {previewUrl ? (
            <div className="mt-3 max-w-xs overflow-hidden rounded-xl border border-slate-700">
              <img
                src={previewUrl}
                alt="Selected item preview"
                className="h-40 w-full object-cover"
              />
            </div>
          ) : null}

          {errors.image ? (
            <p
              id="report-image-error"
              role="alert"
              className="mt-1 text-xs text-rose-400"
            >
              {errors.image}
            </p>
          ) : null}

          {imageFile ? (
            <div className="mt-4 space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">
                    Gemini Image Intelligence (Firebase AI Logic)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Extracts category, colors, brand, material, and marks for review. Only
                    your item photo and description are sent.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={disabled || aiAnalyzing || isUnchangedAnalyzedImage}
                  onClick={() => {
                    void handleAnalyzeWithGemini();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {aiAnalyzing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Analyzing with Gemini...</span>
                    </>
                  ) : isUnchangedAnalyzedImage ? (
                    <span>Analyzed for this image</span>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Analyze Image with Gemini</span>
                    </>
                  )}
                </button>
              </div>

              {aiError ? (
                <div
                  role="alert"
                  className={
                    aiNotConfigured
                      ? 'flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between'
                      : 'flex flex-col gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between'
                  }
                >
                  <span>{aiError}</span>
                  {!aiNotConfigured ? (
                    <button
                      type="button"
                      onClick={() => {
                        void handleAnalyzeWithGemini();
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-400/40 bg-rose-950/60 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-900/60"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Retry AI Analysis</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {aiAppliedNotice ? (
                <p role="status" className="text-xs text-emerald-300">
                  {aiAppliedNotice}
                </p>
              ) : null}

              {aiCharacteristics ? (
                <AiCharacteristicsReview
                  characteristics={aiCharacteristics}
                  fromCache={aiFromCache}
                  onChange={setAiCharacteristics}
                  onApplyToForm={handleApplyAiToForm}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        {!isLost ? (
          <div className="sm:col-span-2">
            <VerificationQuestionsEditor
              drafts={questionDrafts}
              idPrefix="finder-q"
              disabled={disabled || isSubmitting}
              error={questionError}
              onChange={setQuestionDrafts}
            />
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-end border-t border-slate-800/80 pt-4">
        <button
          type="submit"
          disabled={disabled || isSubmitting}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving report...</span>
            </>
          ) : (
            <span>Submit {isLost ? 'Lost' : 'Found'} Report</span>
          )}
        </button>
      </div>
    </form>
  );
}
