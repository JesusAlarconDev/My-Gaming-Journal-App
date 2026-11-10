import { render, screen } from '@testing-library/react';
import { makeItem } from './testItems';
import { PlayRecord } from './PlayRecord';

const { entry: BARE } = makeItem();

describe('PlayRecord', () => {
  it('shows the start day, the end day and the time played', () => {
    render(
      <PlayRecord
        entry={{
          ...BARE,
          startedAt: '2026-09-02T00:00:00.000Z',
          completedAt: '2026-09-30T00:00:00.000Z',
          playtimeMinutes: 4380,
        }}
      />,
    );
    expect(screen.getByText(/^Empecé el 2 sept?\.? 2026$/)).toBeInTheDocument();
    expect(screen.getByText(/^Terminé el 30 sept?\.? 2026$/)).toBeInTheDocument();
    expect(screen.getByText('Tiempo jugado: 73 h')).toBeInTheDocument();
  });

  it('shows only what was written', () => {
    render(<PlayRecord entry={{ ...BARE, startedAt: '2026-09-02T00:00:00.000Z' }} />);
    expect(screen.getByText(/^Empecé el/)).toBeInTheDocument();
    expect(screen.queryByText(/Terminé el/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tiempo jugado/)).not.toBeInTheDocument();
  });

  it('shows hours and minutes together', () => {
    render(<PlayRecord entry={{ ...BARE, playtimeMinutes: 150 }} />);
    expect(screen.getByText('Tiempo jugado: 2 h 30 min')).toBeInTheDocument();
  });

  it('shows a playtime of zero, which the player wrote on purpose', () => {
    render(<PlayRecord entry={{ ...BARE, playtimeMinutes: 0 }} />);
    expect(screen.getByText('Tiempo jugado: 0 min')).toBeInTheDocument();
  });

  it('shows an end day without a start day', () => {
    render(<PlayRecord entry={{ ...BARE, completedAt: '2026-05-05T00:00:00.000Z' }} />);
    expect(screen.getByText(/^Terminé el 5 may\.? 2026$/)).toBeInTheDocument();
    expect(screen.queryByText(/Empecé el/)).not.toBeInTheDocument();
  });

  it('draws nothing when there is nothing to show', () => {
    const { container } = render(<PlayRecord entry={BARE} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the saved day, not the day of the viewer: midnight UTC and the last minute of the day', () => {
    render(
      <PlayRecord
        entry={{
          ...BARE,
          startedAt: '2026-09-02T00:00:00.000Z',
          completedAt: '2026-09-02T23:59:59.000Z',
        }}
      />,
    );
    expect(screen.getByText(/^Empecé el 2 sept?\.? 2026$/)).toBeInTheDocument();
    expect(screen.getByText(/^Terminé el 2 sept?\.? 2026$/)).toBeInTheDocument();
  });
});
