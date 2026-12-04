import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Game, JournalEntry } from '@game-journal/contracts';
import { emptyDraft, type DraftErrors, type EntryDraft } from '@/lib/entryDraft';
import type { CollectionItem } from '@/lib/library';
import { EditFirstPage } from './EditFirstPage';
import { captureEditing } from './testItems';

const game = (id: string, title: string, coverUrl?: string): Game => ({
  id,
  title,
  source: 'custom',
  platforms: [],
  genres: [],
  coverUrl,
});
const hadesEntry: JournalEntry = {
  id: 'entry-hades',
  userId: 'u1',
  gameId: 'hades',
  status: 'completed',
  loggedAt: '2026-09-20T22:10:00.000Z',
  captures: [],
};

const collection: CollectionItem[] = [
  { game: game('hades', 'Hades', '/mock/covers/hades.svg'), entry: hadesEntry },
  { game: game('hollow', 'Hollow Knight', '/mock/covers/hollow.svg') },
  { game: game('skyrim', 'Skyrim') },
];

function setup(
  props: {
    draft?: EntryDraft;
    errors?: DraftErrors;
    gameLocked?: boolean;
  } = {},
) {
  const onChange = vi.fn();
  const onGoToEntry = vi.fn();
  render(
    <EditFirstPage
      draft={props.draft ?? emptyDraft()}
      errors={props.errors ?? {}}
      collection={collection}
      gameLocked={props.gameLocked}
      onChange={onChange}
      onGoToEntry={onGoToEntry}
      captureEditing={captureEditing()}
    />,
  );
  return { onChange, onGoToEntry };
}

describe('EditFirstPage', () => {
  describe('with no game chosen yet', () => {
    it('has "Tu próxima aventura" as its heading and the search box under it', () => {
      setup();
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      expect(screen.getByRole('combobox', { name: 'Juego' })).toBeInTheDocument();
    });

    it('is called "Nueva entrada" for assistive technology', () => {
      setup();
      expect(screen.getByRole('region', { name: 'Nueva entrada' })).toBeInTheDocument();
    });

    it('has no cover and no button to change the game', () => {
      setup();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cambiar de juego' })).not.toBeInTheDocument();
    });

    it('hands over a game of the catalogue that the player picks', () => {
      const { onChange } = setup();
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hollow' } });
      fireEvent.click(screen.getByRole('option', { name: /Hollow Knight/ }));
      expect(onChange).toHaveBeenCalledWith('game', { kind: 'existing', gameId: 'hollow' });
    });

    it('hands over a title the player typed as a new game', () => {
      const { onChange } = setup();
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Mi juego' } });
      fireEvent.click(screen.getByRole('option', { name: /Añadir «Mi juego» como juego nuevo/ }));
      expect(onChange).toHaveBeenCalledWith('game', { kind: 'new', title: 'Mi juego' });
    });

    it('sends the player to the entry of a game that already has one', () => {
      const { onChange, onGoToEntry } = setup();
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hades' } });
      fireEvent.click(screen.getByRole('option', { name: /Hades/ }));
      expect(onGoToEntry).toHaveBeenCalledWith(hadesEntry);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('shows the error of the game on the search box', () => {
      setup({ errors: { game: { key: 'book.errors.gameRequired' } } });
      const box = screen.getByRole('combobox');
      expect(box).toBeInvalid();
      expect(box).toHaveAccessibleDescription('Elige un juego.');
    });
  });

  describe('with a game of the catalogue chosen', () => {
    const draft = emptyDraft('hollow');

    it('has its title as the heading, and no search box', () => {
      setup({ draft });
      expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toBeVisible();
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Primera página de Hollow Knight' })).toBeVisible();
    });

    it('shows its cover', () => {
      setup({ draft });
      expect(screen.getByRole('img', { name: 'Portada de Hollow Knight' })).toHaveAttribute(
        'src',
        '/mock/covers/hollow.svg',
      );
    });

    it('shows a placeholder instead of a cover when the game has none', () => {
      setup({ draft: emptyDraft('skyrim') });
      expect(screen.getByRole('heading', { level: 2, name: 'Skyrim' })).toBeVisible();
      expect(screen.queryByRole('img', { name: /Portada/ })).not.toBeInTheDocument();
    });

    it('lets the player change the game, which empties the choice', () => {
      const { onChange } = setup({ draft });
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar de juego' }));
      expect(onChange).toHaveBeenCalledWith('game', undefined);
    });
  });

  describe('with a title typed by the player', () => {
    it('uses it as the heading, with a placeholder cover', () => {
      setup({ draft: { ...emptyDraft(), game: { kind: 'new', title: 'Mi juego' } } });
      expect(screen.getByRole('heading', { level: 2, name: 'Mi juego' })).toBeVisible();
      expect(screen.queryByRole('img', { name: /Portada/ })).not.toBeInTheDocument();
    });
  });

  describe('when editing', () => {
    const draft = emptyDraft('hades');

    it('shows the title of the game, which cannot be changed', () => {
      setup({ draft, gameLocked: true });
      expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Cambiar de juego' })).not.toBeInTheDocument();
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    });
  });

  describe('the rating', () => {
    it('is a group of five stars that reports the one chosen', () => {
      const { onChange } = setup();
      const group = screen.getByRole('group', { name: 'Valoración' });
      expect(within(group).getAllByRole('radio')).toHaveLength(5);
      fireEvent.click(within(group).getByRole('radio', { name: '4 de 5 estrellas' }));
      expect(onChange).toHaveBeenCalledWith('rating', 4);
    });

    it('shows the rating of the draft and lets the player remove it', () => {
      const { onChange } = setup({ draft: { ...emptyDraft(), rating: 3 } });
      expect(screen.getByRole('radio', { name: '3 de 5 estrellas' })).toBeChecked();
      fireEvent.click(screen.getByRole('button', { name: 'Quitar valoración' }));
      expect(onChange).toHaveBeenCalledWith('rating', undefined);
    });
  });

  it('shows three free slots to add captures to', () => {
    setup({ draft: emptyDraft('hollow') });
    const slots = screen.getByRole('group', { name: 'Capturas' });
    expect(
      [...slots.querySelectorAll('button')].map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Añadir captura 1', 'Añadir captura 2', 'Añadir captura 3']);
  });

  describe('the review', () => {
    it('is a text area named "Tu reseña" that shows and reports the text', () => {
      const { onChange } = setup({ draft: { ...emptyDraft(), review: 'Una joya.' } });
      const review = screen.getByRole('textbox', { name: 'Tu reseña' });
      expect(review).toHaveValue('Una joya.');
      fireEvent.change(review, { target: { value: 'Una joya oscura.' } });
      expect(onChange).toHaveBeenCalledWith('review', 'Una joya oscura.');
    });

    it('shows its error with the field', () => {
      setup({ errors: { review: { key: 'book.errors.textTooLong', params: { max: 2000 } } } });
      const review = screen.getByRole('textbox', { name: 'Tu reseña' });
      expect(review).toBeInvalid();
      expect(review).toHaveAccessibleDescription('El texto no puede pasar de 2000 caracteres.');
    });
  });

  describe('the focus', () => {
    it('goes to the title after the game is chosen', () => {
      const props = {
        errors: {},
        collection,
        onChange: vi.fn(),
        onGoToEntry: vi.fn(),
        captureEditing: captureEditing(),
      };
      const { rerender } = render(<EditFirstPage draft={emptyDraft()} {...props} />);
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hollow' } });
      fireEvent.click(screen.getByRole('option', { name: /Hollow Knight/ }));
      rerender(<EditFirstPage draft={emptyDraft('hollow')} {...props} />);
      expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toHaveFocus();
    });

    it('goes back to the search box after changing the game', () => {
      const props = {
        errors: {},
        collection,
        onChange: vi.fn(),
        onGoToEntry: vi.fn(),
        captureEditing: captureEditing(),
      };
      const { rerender } = render(<EditFirstPage draft={emptyDraft('hollow')} {...props} />);
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar de juego' }));
      rerender(<EditFirstPage draft={emptyDraft()} {...props} />);
      expect(screen.getByRole('combobox')).toHaveFocus();
    });
  });
});
