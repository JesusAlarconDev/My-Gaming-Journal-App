import { screen, within } from '@testing-library/react';
import { useFastServices } from '@/test/fastServices';
import { renderView } from '@/test/renderRoutes';
import { DashboardPage } from './DashboardPage';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Dashboard after writing in the journal', () => {
  it('shows an entry written by the player first among the latest, and counts it', async () => {
    const { fast } = useFastServices();
    await fast.journal.createEntry({ gameId: 'game-elden-ring', status: 'playing', rating: 5 });
    renderView(<DashboardPage />);

    const summary = await screen.findByRole('region', { name: 'Resumen' });
    const figure = (label: string) =>
      within(summary).getByText(label).closest('div')!.querySelector('dd')!.textContent;
    expect(figure('Juegos registrados')).toBe('7');
    expect(figure('Jugando ahora')).toBe('2');

    const recent = screen.getByRole('region', { name: 'Últimas entradas' });
    const titles = within(recent)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles[0]).toBe('Elden Ring');
  });

  it('shows an edited entry with what was changed', async () => {
    const { fast } = useFastServices();
    const [newest] = await fast.journal.listEntries();
    await fast.journal.updateEntry(newest!.id, { status: 'abandoned', rating: 1 });
    renderView(<DashboardPage />);

    const summary = await screen.findByRole('region', { name: 'Resumen' });
    const recent = screen.getByRole('region', { name: 'Últimas entradas' });
    expect(within(recent).getByText('Abandonado')).toBeInTheDocument();
    expect(within(summary).getByText('Juegos registrados')).toBeInTheDocument();
  });
});
