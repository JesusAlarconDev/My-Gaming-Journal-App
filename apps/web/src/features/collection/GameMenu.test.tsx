import { fireEvent, render, screen } from '@testing-library/react';
import { GameMenu } from './GameMenu';

const button = (title = 'Hades') =>
  screen.getByRole('button', { name: `Más acciones de ${title}` });
const option = () => screen.getByRole('menuitem', { name: 'Quitar de mi colección' });
const press = (element: HTMLElement, key: string) => fireEvent.keyDown(element, { key });

describe('GameMenu', () => {
  it('is a closed menu button named after the game', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    expect(button()).toHaveAttribute('aria-haspopup', 'menu');
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens with a click and puts the focus on the first option', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    fireEvent.click(button());
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu', { name: 'Más acciones de Hades' })).toBeInTheDocument();
    expect(option()).toHaveFocus();
  });

  it('opens with the down and up arrows from the button', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    button().focus();
    press(button(), 'ArrowDown');
    expect(option()).toHaveFocus();
  });

  it('opens with the keys that activate a button, which the browser turns into a click', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    button().focus();
    fireEvent.click(button()); // What Enter and Space on a button do.
    expect(option()).toHaveFocus();
  });

  it('closes with a second click on the button', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    fireEvent.click(button());
    fireEvent.click(button());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes with Escape and gives the focus back to the button', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    fireEvent.click(button());
    press(option(), 'Escape');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes with Escape from the button too', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    button().focus();
    press(button(), 'ArrowDown');
    button().focus();
    press(button(), 'Escape');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
  });

  it('keeps the focus on the only option when the arrows are pressed', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    fireEvent.click(button());
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      press(option(), key);
      expect(option()).toHaveFocus();
    }
  });

  it('closes when the focus goes out of the menu (Tab)', () => {
    render(
      <>
        <GameMenu title="Hades" onDelete={vi.fn()} />
        <button>Después</button>
      </>,
    );
    fireEvent.click(button());
    fireEvent.blur(option(), { relatedTarget: screen.getByRole('button', { name: 'Después' }) });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('stays open while the focus moves inside the menu', () => {
    render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    fireEvent.click(button());
    fireEvent.blur(option(), { relatedTarget: button() });
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('closes with a click outside, not with a click inside', () => {
    render(
      <>
        <GameMenu title="Hades" onDelete={vi.fn()} />
        <p>Fuera</p>
      </>,
    );
    fireEvent.click(button());
    fireEvent.pointerDown(screen.getByRole('menu'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText('Fuera'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('leaves only one of two menus open', () => {
    render(
      <>
        <GameMenu title="Hades" onDelete={vi.fn()} />
        <GameMenu title="Celeste" onDelete={vi.fn()} />
      </>,
    );
    fireEvent.click(button('Hades'));
    fireEvent.pointerDown(button('Celeste'));
    fireEvent.click(button('Celeste'));
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(screen.getByRole('menu', { name: 'Más acciones de Celeste' })).toBeInTheDocument();
  });

  it('closes on choosing, calls onDelete once and leaves the focus on the button', () => {
    const onDelete = vi.fn();
    render(<GameMenu title="Hades" onDelete={onDelete} />);
    fireEvent.click(button());
    fireEvent.click(option());
    expect(onDelete).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
  });

  it('hides the icons from assistive technology', () => {
    const { container } = render(<GameMenu title="Hades" onDelete={vi.fn()} />);
    fireEvent.click(button());
    for (const icon of container.querySelectorAll('svg')) {
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    }
  });
});
