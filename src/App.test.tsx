import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App synced Phase 1 + Phase 2 experience', () => {
  it('renders all 7 core navigation views and clearly labels Sample Data in demo mode', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByRole('heading', {
        name: /find anything\. match intelligently\. verify securely\./i,
      }),
    ).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /primary navigation/i });
    expect(nav).toBeInTheDocument();

    for (const label of [
      /^dashboard$/i,
      /^report lost$/i,
      /^report found$/i,
      /^ai discovery$/i,
      /^match center$/i,
      /^verify$/i,
      /^my reports/i,
    ]) {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument();
    }

    expect(screen.getAllByText(/sample data/i).length).toBeGreaterThan(0);

    await user.click(within(nav).getByRole('button', { name: /^match center$/i }));
    expect(
      screen.getByRole('heading', { name: /ranked opposite-type matches/i }),
    ).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: /^verify$/i }));
    expect(
      screen.getByRole('heading', {
        name: /verify ownership without exposing expected answers/i,
      }),
    ).toBeInTheDocument();
  });
});
