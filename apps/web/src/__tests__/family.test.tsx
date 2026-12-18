import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { FamilyPanel } from '../components/FamilyPanel';
import { HistoricalReplayPanel } from '../components/HistoricalReplayPanel';
import { createApiClient } from '../api/client';
import { createMemoryStorage } from '../utils/storage';

function mockClient(handler: (path: string, method: string, body: unknown) => unknown, role: 'adult' | 'family') {
  return createApiClient({ role, storage: createMemoryStorage(), fetcher: async (target, init) => {
    const path = new URL(String(target)).pathname.replace(/^\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined;
    if (path === '/devices') {
      expect(body).toEqual({ role });
      return Response.json({ data: { token: role, principalId: role, expiresAt: new Date(Date.now() + 86_400_000).toISOString() } });
    }
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${role}`);
    return Response.json({ data: handler(path, init?.method ?? 'GET', body) });
  } });
}

test('adult must select status consent and Telegram consent is separately opt-in', async () => {
  const request = vi.fn((path: string) => path === '/pairing/requests' ?
    [{ id: 'my-test-id', state: 'pending', alerts: false }] : { ok: true });
  const adult = mockClient(request, 'adult');
  render(<FamilyPanel language="en" adult={adult} family={mockClient(() => [], 'family')} onAdultLinks={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Manage sharing' }));
  const approve = await screen.findByRole('button', { name: 'Approve status sharing' });
  expect(approve).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Share walking status/ }));
  expect(approve).toBeEnabled();
  fireEvent.click(approve);
  await waitFor(() => expect(request).toHaveBeenCalledWith('/pairing/my-test-id/approve', 'POST',
    { shareStatus: true, shareAlerts: false }));
});

test('family dashboard shows stale state, completion and a failed delivery without claiming success', async () => {
  const now = Date.now();
  const request = (path: string) => {
    if (path === '/telegram/status') return { configured: true, linked: true };
    if (path === '/family/status') return [
      { id: 'first', linkId: 'linkone', phase: 'paused', status: 'UNKNOWN', lastUpdateAt: now - 60_000,
        alert: { episode: 1, at: now - 60_000, delivery: 'failed' } },
      { id: 'second', linkId: 'linktwo', phase: 'completed', status: 'STOPPED', lastUpdateAt: now, endedAt: now, alert: null },
    ];
    return [];
  };
  render(<FamilyPanel language="en" adult={mockClient(() => [], 'adult')} family={mockClient(request, 'family')} onAdultLinks={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Family dashboard' }));
  expect(await screen.findByRole('article', { name: 'Paused' })).toBeInTheDocument();
  expect(screen.getByRole('article', { name: 'Completed' })).toBeInTheDocument();
  expect(screen.getByText(/Telegram delivery failed/)).toBeInTheDocument();
  expect(screen.queryByText('Outside your zone')).not.toBeInTheDocument();
});

test('historical observations step by report time with an explicit archive and missing AQI label', async () => {
  const client = mockClient(path => {
    expect(path).toBe('/replay/2025-12-24');
    return { mode: 'historical_replay', station: 'VIDP', source: 'IEM', sourceUrl: 'https://mesonet.agron.iastate.edu/',
      observations: [{ at: '2025-12-24T00:00:00Z', temperatureC: 10, visibilityM: 257 },
        { at: '2025-12-24T00:30:00Z', temperatureC: 11, visibilityM: 300 }] };
  }, 'adult');
  render(<HistoricalReplayPanel client={client} language="en" />);
  fireEvent.click(screen.getByRole('button', { name: /Open archived/ }));
  expect(await screen.findByText(/AQI is unavailable/)).toBeInTheDocument();
  expect(screen.getByText('Visibility: 257 m')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next observation' }));
  expect(screen.getByText('Visibility: 300 m')).toBeInTheDocument();
});
