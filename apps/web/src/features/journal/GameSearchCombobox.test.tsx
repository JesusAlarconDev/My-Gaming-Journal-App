import { createRef } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Game, JournalEntry } from '@game-journal/contracts';
import type { CollectionItem } from '@/lib/library';
import { GameSearchCombobox } from './GameSearchCombobox';

const game = (id: string, title: string): Game => ({
  id,
  title,
  source: 'custom',
  platforms: [],
  genres: [],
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
  { game: game('hades', 'Hades'), entry: hadesEntry },
  { game: game('hollow', 'Hollow Knight') },
  { game: game('disco', 'Disco Elysium') },
  { game: game('pokemon', 'Pokémon Rojo') },
];

function setup(props: Partial<Parameters<typeof GameSearchCombobox>[0]> = {}) {
  const onSelect = vi.fn();
  const onGoToEntry = vi.fn();
  render(
    <GameSearchCombobox
      collection={collection}
      onSelect={onSelect}
      onGoToEntry={onGoToEntry}
      {...props}
    />,
  );
  const box = screen.getByRole('combobox', { name: 'Juego' });
  const type = (text: string) => fireEvent.change(box, { target: { value: text } });
  const key = (name: string) => fireEvent.keyDown(box, { key: name });
  return { box, type, key, onSelect, onGoToEntry };
}

describe('GameSearchCombobox', () => {
  describe('the field', () => {
    it('is a combobox named "Juego" that offers a list, collapsed at the start', () => {
      const { box } = setup();
      expect(box).toHaveAttribute('aria-autocomplete', 'list');
      expect(box).toHaveAttribute('aria-expanded', 'false');
      expect(box).not.toHaveAttribute('aria-controls');
      expect(box).not.toHaveAttribute('aria-activedescendant');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('forwards its ref, so the page can move the focus here', () => {
      const ref = createRef<HTMLInputElement>();
      setup({ ref });
      expect(ref.current).toBe(screen.getByRole('combobox'));
    });

    it('does not suggest the browser history and limits the length of a title', () => {
      const { box } = setup();
      expect(box).toHaveAttribute('autocomplete', 'off');
      expect(box).toHaveAttribute('maxlength', '120');
    });
  });

  describe('the list', () => {
    it('opens while typing and is the one the field controls', () => {
      const { box, type } = setup();
      type('ho');
      const list = screen.getByRole('listbox');
      expect(box).toHaveAttribute('aria-expanded', 'true');
      expect(box).toHaveAttribute('aria-controls', list.id);
      expect(within(list).getByRole('option', { name: /^Hollow Knight/ })).toBeInTheDocument();
    });

    it('filters ignoring case and accents', () => {
      const { type } = setup();
      type('POKEMON');
      expect(screen.getByRole('option', { name: /^Pokémon Rojo/ })).toBeInTheDocument();
      type('hollow');
      expect(screen.queryByRole('option', { name: /^Pokémon Rojo/ })).not.toBeInTheDocument();
    });

    it('stays closed for blank text', () => {
      const { box, type } = setup();
      type('   ');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(box).toHaveAttribute('aria-expanded', 'false');
    });

    it('offers to add the typed title as a new game when nothing matches exactly', () => {
      const { type } = setup();
      type('Mi juego raro');
      const options = screen.getAllByRole('option');
      expect(options).toHaveLength(1);
      expect(options[0]).toHaveTextContent('Añadir «Mi juego raro» como juego nuevo');
    });

    it('offers it after the partial matches too', () => {
      const { type } = setup();
      type('Had');
      const names = screen.getAllByRole('option').map((o) => o.textContent);
      expect(names[0]).toMatch(/^Hades/);
      expect(names.at(-1)).toBe('Añadir «Had» como juego nuevo');
    });

    it('does not offer to add a title that already exists, whatever its case or accents', () => {
      const { type } = setup();
      type('hollow KNIGHT');
      expect(screen.getAllByRole('option')).toHaveLength(1);
      expect(screen.queryByText(/como juego nuevo/)).not.toBeInTheDocument();
    });

    it('marks the games that already have an entry, and says choosing one goes to it', () => {
      const { type } = setup();
      type('hades');
      const option = screen.getByRole('option', { name: /Hades/ });
      expect(option).toHaveTextContent('Ya está en tu diario · Ir a su entrada');
      type('hollow');
      expect(screen.getByRole('option', { name: /^Hollow Knight/ })).not.toHaveTextContent(
        'Ya está en tu diario',
      );
    });
  });

  describe('the keyboard', () => {
    it('moves a highlighted option with the arrows, keeping the focus in the field', () => {
      const { box, type, key } = setup();
      type('h');
      expect(box).not.toHaveAttribute('aria-activedescendant');

      key('ArrowDown');
      const options = screen.getAllByRole('option');
      expect(box).toHaveAttribute('aria-activedescendant', options[0]!.id);
      expect(options[0]).toHaveAttribute('aria-selected', 'true');
      expect(options[1]).toHaveAttribute('aria-selected', 'false');

      key('ArrowDown');
      expect(box).toHaveAttribute('aria-activedescendant', options[1]!.id);
      key('ArrowUp');
      expect(box).toHaveAttribute('aria-activedescendant', options[0]!.id);
    });

    it('wraps around at both ends', () => {
      const { box, type, key } = setup();
      type('had'); // Hades, and the option to add "had" as a new game.
      const [first, second] = screen.getAllByRole('option');
      expect(screen.getAllByRole('option')).toHaveLength(2);

      key('ArrowDown');
      expect(box).toHaveAttribute('aria-activedescendant', first!.id);
      key('ArrowDown');
      expect(box).toHaveAttribute('aria-activedescendant', second!.id);
      key('ArrowDown');
      expect(box).toHaveAttribute('aria-activedescendant', first!.id);
      key('ArrowUp');
      expect(box).toHaveAttribute('aria-activedescendant', second!.id);
    });

    it('opens the list with the down arrow after it was closed, on the first option', () => {
      const { box, type, key } = setup();
      type('ho');
      key('Escape');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      key('ArrowDown');
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      expect(box).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[0]!.id);
    });

    it('does nothing with the arrows when there is nothing typed', () => {
      const { box, key } = setup();
      key('ArrowDown');
      key('ArrowUp');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(box).toHaveAttribute('aria-expanded', 'false');
    });

    it('chooses the highlighted game with Enter', () => {
      const { type, key, onSelect } = setup();
      type('hollow');
      key('ArrowDown');
      key('Enter');
      expect(onSelect).toHaveBeenCalledWith({ kind: 'existing', gameId: 'hollow' });
    });

    it('does nothing with Enter when no option is highlighted', () => {
      const { type, key, onSelect, onGoToEntry } = setup();
      type('hollow');
      key('Enter');
      expect(onSelect).not.toHaveBeenCalled();
      expect(onGoToEntry).not.toHaveBeenCalled();
    });

    it('closes the list with Escape, and clears the text with a second Escape', () => {
      const { box, type, key } = setup();
      type('ho');
      key('Escape');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(box).toHaveValue('ho');
      key('Escape');
      expect(box).toHaveValue('');
    });

    it('keeps Escape from reaching whatever is behind the field while it has something to close', () => {
      const { box, type } = setup();
      type('ho');
      const stop = vi.fn();
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      event.stopPropagation = stop;
      box.dispatchEvent(event);
      expect(stop).toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(true);
    });

    it('leaves Escape alone when the field is empty and closed', () => {
      const { box } = setup();
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      box.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });

    it('closes the list when the focus leaves the field', () => {
      const { box, type } = setup();
      type('ho');
      fireEvent.blur(box);
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('opens the list again as soon as the player types more', () => {
      const { box, type } = setup();
      type('ho');
      fireEvent.blur(box);
      type('hol');
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });
  });

  describe('choosing', () => {
    it('reports an existing game of the catalogue', () => {
      const { type, onSelect } = setup();
      type('disco');
      fireEvent.click(screen.getByRole('option', { name: /^Disco Elysium/ }));
      expect(onSelect).toHaveBeenCalledWith({ kind: 'existing', gameId: 'disco' });
    });

    it('goes to the entry of a game that already has one, without selecting it', () => {
      const { type, key, onSelect, onGoToEntry } = setup();
      type('hades');
      key('ArrowDown');
      key('Enter');
      expect(onGoToEntry).toHaveBeenCalledWith(hadesEntry);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('goes to the entry with a click too', () => {
      const { type, onGoToEntry } = setup();
      type('hades');
      fireEvent.click(screen.getByRole('option', { name: /Hades/ }));
      expect(onGoToEntry).toHaveBeenCalledWith(hadesEntry);
    });

    it('reports the typed title as a new game, cleaned up', () => {
      const { type, onSelect } = setup();
      type('  Mi   juego raro ');
      fireEvent.click(screen.getByRole('option', { name: /como juego nuevo/ }));
      expect(onSelect).toHaveBeenCalledWith({ kind: 'new', title: 'Mi juego raro' });
    });

    it('empties the field and closes the list once something is chosen', () => {
      const { box, type, onSelect } = setup();
      type('disco');
      fireEvent.click(screen.getByRole('option', { name: /^Disco Elysium/ }));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(box).toHaveValue('');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('keeps the focus in the field when an option is pressed', () => {
      const { type } = setup();
      type('disco');
      const option = screen.getByRole('option', { name: /^Disco Elysium/ });
      const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      option.dispatchEvent(press);
      expect(press.defaultPrevented).toBe(true);
    });
  });

  describe('announcements', () => {
    it('says how many games match', () => {
      const { type } = setup();
      type('h');
      expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('2 resultados');
    });

    it('says when nothing matches, while still offering to add the title', () => {
      const { type } = setup();
      type('zzz');
      expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Sin resultados');
      expect(screen.getByRole('option', { name: /como juego nuevo/ })).toBeInTheDocument();
    });

    it('says nothing for blank text', () => {
      setup();
      expect(document.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement();
    });
  });

  describe('an error', () => {
    it('is shown under the field, which is marked invalid and reads it', () => {
      const { box } = setup({ error: 'Elige un juego.' });
      expect(box).toBeInvalid();
      expect(box).toHaveAccessibleDescription('Elige un juego.');
    });

    it('does not mark the field when there is none', () => {
      const { box } = setup();
      expect(box).toBeValid();
    });
  });

  it('works with an empty catalogue: only the option to add a game', () => {
    const { type } = setup({ collection: [] });
    type('Algo');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent('Añadir «Algo» como juego nuevo');
  });
});

describe('GameSearchCombobox with the catalogue (012)', () => {
  it('moves with the keyboard through both groups and chooses a catalogue game', async () => {
    const { box, type, key, onSelect } = setup();
    type('hollow');
    await screen.findByRole('option', { name: /Silksong/ });

    // The player's own "Hollow Knight" comes first; then the catalogue's two.
    key('ArrowDown');
    key('ArrowDown');
    key('ArrowDown');
    const chosen = screen.getAllByRole('option')[2]!;
    expect(box).toHaveAttribute('aria-activedescendant', chosen.id);
    expect(chosen).toHaveTextContent('Silksong');
    key('Enter');
    expect(onSelect).toHaveBeenCalledWith({
      kind: 'catalog',
      igdbId: 104,
      title: 'Hollow Knight: Silksong',
    });
  });

  it('keeps the highlighted option when the results arrive above it', async () => {
    const { box, type, key } = setup();
    type('silk');
    key('ArrowDown');
    const create = screen.getByRole('option', { name: /como juego nuevo/ });
    expect(box).toHaveAttribute('aria-activedescendant', create.id);
    await screen.findByRole('option', { name: /Silksong/ });
    expect(box).toHaveAttribute('aria-activedescendant', create.id);
  });

  it('lists a game of the collection once, when the catalogue finds it too', async () => {
    const mine: CollectionItem = {
      game: { ...game('doom', 'Doom'), source: 'igdb', igdbId: 102 },
    };
    const { type } = setup({ collection: [mine] });
    type('doom');
    // The other "Doom" of the catalogue is a different game.
    await screen.findByRole('option', { name: /Doom \(2016\)/ });
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.queryByRole('option', { name: /1993/ })).not.toBeInTheDocument();
  });

  it('announces the search and its results', async () => {
    const { type } = setup();
    type('silk');
    const live = document.querySelector('[aria-live="polite"]')!;
    expect(live).toHaveTextContent('Buscando en el catálogo…');
    await screen.findByRole('option', { name: /Silksong/ });
    expect(live).toHaveTextContent('1 resultado en el catálogo');
  });
});
