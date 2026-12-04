import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { EntryCapture } from '@game-journal/contracts';
import { render } from '@/test/render';
import { EditCaptures, type CaptureEditing } from './EditCaptures';
import { captureEditing, makeCaptures } from './testItems';

const slots = () => screen.getByRole('group', { name: 'Capturas' });
const button = (name: string) => screen.getByRole('button', { name });
const names = () =>
  within(slots())
    .queryAllByRole('button')
    .map((found) => found.getAttribute('aria-label'));
const input = () => screen.getByTestId<HTMLInputElement>('capture-file');
const dialog = () => screen.getByRole('dialog', { name: '¿Quitar esta captura?' });

function show(urls: string[] = [], changes: Partial<CaptureEditing> = {}) {
  const editing = captureEditing(changes);
  const view = render(
    <EditCaptures captures={makeCaptures(...urls)} gameTitle="Hades" editing={editing} />,
  );
  return { ...view, editing };
}

/** Holds the list like the draft does, removing what the component asks for. */
function Removing({
  urls,
  savedIds = [],
  result = true,
}: {
  urls: string[];
  savedIds?: string[];
  result?: boolean;
}) {
  const [captures, setCaptures] = useState<EntryCapture[]>(makeCaptures(...urls));
  return (
    <EditCaptures
      captures={captures}
      gameTitle="Hades"
      editing={captureEditing({
        savedIds,
        onRemove: async (id) => {
          if (result) setCaptures((current) => current.filter((capture) => capture.id !== id));
          return result;
        },
      })}
    />
  );
}

describe('free slots', () => {
  it('shows three of them in a new entry', () => {
    show();
    expect(names()).toEqual(['Añadir captura 1', 'Añadir captura 2', 'Añadir captura 3']);
    expect(within(slots()).queryByRole('img')).not.toBeInTheDocument();
  });

  it('keeps only the free ones after the captures there are, and none with three', () => {
    const { unmount } = show(['/a.png']);
    expect(names()).toEqual([
      'Ver captura 1 de Hades en grande',
      'Quitar captura 1',
      'Añadir captura 2',
      'Añadir captura 3',
    ]);
    unmount();
    show(['/a.png', '/b.png', '/c.png']);
    expect(screen.queryByRole('button', { name: /Añadir captura/ })).not.toBeInTheDocument();
  });

  it('opens the file chooser, which takes only the three formats', () => {
    show();
    const click = vi.spyOn(input(), 'click').mockImplementation(() => {});
    fireEvent.click(button('Añadir captura 2'));
    expect(click).toHaveBeenCalled();
    expect(input()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
  });

  it('hands over the chosen file', () => {
    const onAdd = vi.fn();
    show([], { onAdd });
    const file = new File(['x'], 'shot.png', { type: 'image/png' });
    fireEvent.change(input(), { target: { files: [file] } });
    expect(onAdd).toHaveBeenCalledWith(file);
  });
});

describe('uploading and its announcements', () => {
  it('marks the slots that are uploading and says so', () => {
    const { container } = show(['/a.png'], { pending: [1] });
    expect(container.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
    expect(screen.getByText('Subiendo captura…')).toBeInTheDocument();
    expect(names()).toContain('Añadir captura 3');
    expect(names()).not.toContain('Añadir captura 2');
  });

  it('keeps a live region that says what happened', () => {
    const { container, rerender } = show();
    const region = container.querySelector('[aria-live="polite"]')!;
    expect(region).toHaveTextContent('');
    rerender(
      <EditCaptures
        captures={makeCaptures('/a.png')}
        gameTitle="Hades"
        editing={captureEditing({ added: 1 })}
      />,
    );
    expect(region).toHaveTextContent('Captura añadida');
    rerender(
      <EditCaptures
        captures={[]}
        gameTitle="Hades"
        editing={captureEditing({
          added: 1,
          error: { key: 'book.captureErrors.tooLarge', params: { max: 50 } },
        })}
      />,
    );
    expect(region).toHaveTextContent(
      'La imagen es demasiado grande. Puedes elegir imágenes de hasta 50 MB.',
    );
    expect(region).not.toHaveTextContent('Captura añadida');
  });
});

describe('seeing one big', () => {
  it('opens the viewer on the one pressed', () => {
    show(['/a.png', '/b.png']);
    fireEvent.click(button('Ver captura 2 de Hades en grande'));
    const viewer = screen.getByRole('dialog', { name: 'Capturas de Hades' });
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/b.png?full');
  });
});

describe('removing', () => {
  const confirm = () =>
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Quitar captura' }));

  it.each([
    ['a saved capture', ['/a.png'], 'Se borrará de la entrada ahora mismo.'],
    ['one not saved yet', [], 'No se añadirá a la entrada.'],
  ])('asks before removing %s', async (_, savedIds, description) => {
    render(<Removing urls={['/a.png']} savedIds={savedIds} />);
    fireEvent.click(button('Quitar captura 1'));
    expect(dialog()).toHaveAccessibleDescription(description);
    confirm();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(slots()).queryByRole('img')).not.toBeInTheDocument();
  });

  it('changes nothing when the player cancels', () => {
    const onRemove = vi.fn(async () => true);
    show(['/a.png'], { onRemove });
    const x = button('Quitar captura 1');
    x.focus();
    fireEvent.click(x);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(x).toHaveFocus();
  });

  it('sends the focus to the capture that takes its place', async () => {
    render(<Removing urls={['/a.png', '/b.png']} />);
    fireEvent.click(button('Quitar captura 1'));
    confirm();
    await waitFor(() => expect(button('Ver captura 1 de Hades en grande')).toHaveFocus());
    expect(within(slots()).getByRole('img')).toHaveAttribute('src', '/b.png');
  });

  it('sends the focus to the free slot when nothing takes its place', async () => {
    render(<Removing urls={['/a.png', '/b.png']} />);
    fireEvent.click(button('Quitar captura 2'));
    confirm();
    await waitFor(() => expect(button('Añadir captura 2')).toHaveFocus());
  });

  it('closes the question and keeps the capture when it could not be removed', async () => {
    render(<Removing urls={['/a.png']} result={false} />);
    const x = button('Quitar captura 1');
    x.focus();
    fireEvent.click(x);
    confirm();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(slots()).getByRole('img')).toBeInTheDocument();
    await waitFor(() => expect(x).toHaveFocus());
  });

  it('does not let the question be answered twice while removing', () => {
    show(['/a.png'], { removing: true });
    fireEvent.click(button('Quitar captura 1'));
    expect(within(dialog()).getByRole('button', { name: 'Quitar captura' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
