import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ItemReport, VerificationQuestionSecret } from '../types';
import type { ValidatedReportPayload } from '../utils/validation';
import { ReportForm } from './ReportForm';

type SubmitReportHandler = (
  payload: ValidatedReportPayload,
  imageFile: File | null,
  submissionToken: string,
  privateQuestions?: VerificationQuestionSecret[],
) => Promise<ItemReport>;

function buildSavedReport(): ItemReport {
  return {
    id: 'report-123',
    type: 'lost',
    status: 'open',
    title: 'Silver Keyring',
    description: 'Three silver keys on a green carabiner clip.',
    category: 'keys',
    locationText: 'Engineering Quad',
    eventDate: '2026-12-01',
    colors: ['silver', 'green'],
    brand: null,
    tags: ['carabiner'],
    imageUrl: null,
    imageStoragePath: null,
    imageHash: null,
    aiCharacteristics: null,
    reporterId: 'user-1',
    reporterDisplayName: 'Alex',
    hasVerificationQuestions: false,
    verificationPrompts: [],
    activeClaimId: null,
    createdAt: '2026-12-01T12:00:00Z',
    updatedAt: '2026-12-01T12:00:00Z',
  };
}

describe('ReportForm', () => {
  it('shows accessible validation errors when required fields are empty or invalid', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReportForm reportType="lost" onSubmitReport={onSubmit} />);

    await user.click(screen.getByRole('button', { name: /submit lost report/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/title must be between/i)).toBeInTheDocument();
    expect(screen.getByText(/description must be between/i)).toBeInTheDocument();
    expect(screen.getByText(/location must be between/i)).toBeInTheDocument();
  });

  it('prevents duplicate submissions when the submit button is clicked repeatedly', async () => {
    const user = userEvent.setup();
    let resolveSubmit: (value: ItemReport) => void = () => {};
    const onSubmit = vi.fn(
      () =>
        new Promise<ItemReport>((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    render(<ReportForm reportType="lost" onSubmitReport={onSubmit} />);

    await user.type(screen.getByLabelText(/item title/i), 'Silver Keyring');
    await user.selectOptions(screen.getByLabelText(/category/i), 'keys');
    await user.type(screen.getByLabelText(/location/i), 'Engineering Quad');
    await user.type(
      screen.getByLabelText(/detailed description/i),
      'Three silver keys on a green carabiner clip.',
    );

    const submitButton = screen.getByRole('button', {
      name: /submit lost report/i,
    });

    await user.click(submitButton);
    await user.click(submitButton);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /saving report/i })).toBeDisabled();

    resolveSubmit(buildSavedReport());

    await waitFor(() => {
      expect(screen.getByText(/lost item report saved/i)).toBeInTheDocument();
    });
  });

  it('displays an error banner if report submission rejects', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new Error('Storage quota exceeded'));

    render(<ReportForm reportType="found" onSubmitReport={onSubmit} />);

    await user.type(screen.getByLabelText(/item title/i), 'Black Backpack');
    await user.type(screen.getByLabelText(/location/i), 'North Cafeteria');
    await user.type(
      screen.getByLabelText(/detailed description/i),
      'Black canvas backpack found under a corner table.',
    );

    await user.click(screen.getByRole('button', { name: /submit found report/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/storage quota exceeded/i);
    });
  });

  it('analyzes an uploaded image, lets the user edit extracted attributes, avoids duplicate calls, and saves reviewed AI data', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitReportHandler>().mockResolvedValue(buildSavedReport());
    const onAnalyze = vi.fn().mockResolvedValue({
      imageHash: 'hash-1',
      fromCache: false,
      model: 'gemini-2.5-flash',
      characteristics: {
        likelyCategory: 'keys',
        colors: ['silver', 'green'],
        brandOrText: null,
        shape: 'Keyring with carabiner',
        material: 'Anodized aluminum',
        distinctiveMarks: ['Small chipped paint'],
        accessories: ['Green carabiner'],
        imageOrigin: 'photograph',
        imageOriginNote:
          'Visual appearance assessment only; never proof of authenticity.',
        confidenceNote: 'Clear overhead photo.',
        summary: 'Silver keys on a green carabiner.',
        tags: ['keys', 'carabiner'],
        analysisConfidence: 'high',
      },
    });

    render(
      <ReportForm
        reportType="lost"
        onSubmitReport={onSubmit}
        onAnalyzeImage={onAnalyze}
      />,
    );

    const fileInput = screen.getByLabelText(/choose image/i, { selector: 'input' });
    const file = new File(['photo-bytes'], 'keys.jpg', { type: 'image/jpeg' });
    await user.upload(fileInput, file);

    const analyzeBtn = screen.getByRole('button', {
      name: /analyze image with gemini/i,
    });
    await user.click(analyzeBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /review & edit extracted attributes/i }),
      ).toBeInTheDocument();
    });

    // Unchanged image should not re-trigger Gemini
    expect(onAnalyze).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: /analyzed for this image/i }),
    ).toBeDisabled();

    // User edits extracted brand/text before saving
    const brandInput = screen.getByLabelText(/brand or visible text/i);
    await user.type(brandInput, 'Yale');

    await user.click(
      screen.getByRole('button', { name: /apply reviewed clues to report fields/i }),
    );

    await user.type(screen.getByLabelText(/item title/i), 'Silver Keyring');
    await user.type(screen.getByLabelText(/location/i), 'Engineering Quad');
    await user.type(
      screen.getByLabelText(/detailed description/i),
      'Three silver keys on a green carabiner clip.',
    );

    await user.click(screen.getByRole('button', { name: /submit lost report/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const submittedPayload = onSubmit.mock.calls[0]?.[0];
    expect(submittedPayload?.brand).toBe('Yale');
    expect(submittedPayload?.aiCharacteristics?.brandOrText).toBe('Yale');
  });

  it('shows retry button when Gemini analysis fails and retries on click', async () => {
    const user = userEvent.setup();
    const onAnalyze = vi
      .fn()
      .mockRejectedValueOnce(new Error('Temporary Gemini outage'))
      .mockResolvedValueOnce({
        imageHash: 'hash-2',
        fromCache: false,
        model: 'gemini-2.5-flash',
        characteristics: {
          likelyCategory: 'other',
          colors: ['blue'],
          brandOrText: null,
          shape: null,
          material: null,
          distinctiveMarks: [],
          accessories: [],
          imageOrigin: 'uncertain',
          imageOriginNote: 'Visual appearance assessment only.',
          confidenceNote: 'Low lighting.',
          summary: 'Blue item.',
          tags: ['blue'],
          analysisConfidence: 'low',
        },
      });

    render(
      <ReportForm
        reportType="found"
        onSubmitReport={vi.fn()}
        onAnalyzeImage={onAnalyze}
      />,
    );

    const fileInput = screen.getByLabelText(/choose image/i, { selector: 'input' });
    await user.upload(fileInput, new File(['img'], 'item.png', { type: 'image/png' }));

    await user.click(screen.getByRole('button', { name: /analyze image with gemini/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/temporary gemini outage/i);
    });

    await user.click(screen.getByRole('button', { name: /retry ai analysis/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /review & edit extracted attributes/i }),
      ).toBeInTheDocument();
    });
    expect(onAnalyze).toHaveBeenCalledTimes(2);
  });

  it('keeps private expected verification answers separate from public Found report payload', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<SubmitReportHandler>().mockResolvedValue(buildSavedReport());

    render(<ReportForm reportType="found" onSubmitReport={onSubmit} />);

    await user.type(screen.getByLabelText(/item title/i), 'Leather Wallet');
    await user.type(screen.getByLabelText(/location/i), 'North Gate');
    await user.type(
      screen.getByLabelText(/detailed description/i),
      'Found brown leather wallet near North Gate benches.',
    );

    await user.click(screen.getByRole('button', { name: /add question/i }));
    await user.type(
      screen.getByLabelText(/question prompt/i),
      'What initials are embossed inside?',
    );
    await user.type(
      screen.getByLabelText(/private expected answer/i),
      'SECRET_INITIALS_AM',
    );

    await user.click(screen.getByRole('button', { name: /submit found report/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const publicPayload = onSubmit.mock.calls[0]?.[0];
    const privateQuestions = onSubmit.mock.calls[0]?.[3];

    expect(JSON.stringify(publicPayload)).not.toContain('SECRET_INITIALS_AM');
    expect(privateQuestions).toEqual([
      {
        id: 'vq-1',
        prompt: 'What initials are embossed inside?',
        expectedAnswer: 'SECRET_INITIALS_AM',
      },
    ]);
  });
});
