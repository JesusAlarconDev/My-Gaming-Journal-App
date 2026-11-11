import { useState } from 'react';
import type { Rating } from '@game-journal/contracts';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { RatingInput } from './RatingInput';

const input = (props: Partial<Parameters<typeof RatingInput>[0]> = {}) => (
  <RatingInput name="rating" legend="Valoración" onChange={vi.fn()} {...props} />
);

const radios = () => screen.getAllByRole('radio');
const filledStars = (container: HTMLElement) =>
  container.querySelectorAll('[data-filled="true"]').length;

describe.each(['sticker', 'mini'] as const)('RatingInput (%s)', (variant) => {
  it('is a group named by its legend with five radios named by their value', () => {
    render(input({ variant }));
    const group = screen.getByRole('group', { name: 'Valoración' });
    const options = within(group).getAllByRole('radio');
    expect(options.map((o) => o.getAttribute('aria-label'))).toEqual([
      '1 de 5 estrellas',
      '2 de 5 estrellas',
      '3 de 5 estrellas',
      '4 de 5 estrellas',
      '5 de 5 estrellas',
    ]);
  });

  it('puts the five radios in one named group, so the arrow keys move between them', () => {
    render(input({ variant, name: 'gameplay' }));
    expect(new Set(radios().map((r) => r.getAttribute('name')))).toEqual(new Set(['gameplay']));
  });

  it('starts with nothing chosen and no "Quitar valoración"', () => {
    const { container } = render(input({ variant }));
    expect(radios().every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(filledStars(container)).toBe(0);
    expect(screen.queryByRole('button', { name: 'Quitar valoración' })).not.toBeInTheDocument();
  });

  it('reports the value of the radio that is chosen', () => {
    const onChange = vi.fn();
    render(input({ variant, onChange }));
    fireEvent.click(screen.getByRole('radio', { name: '3 de 5 estrellas' }));
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('checks the radio of the value and fills the stars up to it', () => {
    const { container } = render(input({ variant, value: 4 }));
    expect(screen.getByRole('radio', { name: '4 de 5 estrellas' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '2 de 5 estrellas' })).not.toBeChecked();
    expect(filledStars(container)).toBe(4);
  });

  it('can be changed to a lower value', () => {
    const onChange = vi.fn();
    render(input({ variant, value: 5, onChange }));
    fireEvent.click(screen.getByRole('radio', { name: '2 de 5 estrellas' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('offers to remove the rating once there is one, and reports no value when it is used', () => {
    const onChange = vi.fn();
    render(input({ variant, value: 3, onChange }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar valoración' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('is a small cross in the corner, outside the row of stars, so it takes no width from them', () => {
    render(input({ variant, value: 3 }));
    const button = screen.getByRole('button', { name: 'Quitar valoración' });
    const stars = radios()[0]!.closest('div')!;
    expect(stars).not.toContainElement(button);
    expect(stars.children).toHaveLength(5);
    expect(button).toHaveClass('absolute');
    // Beside the last star in the small version, so it never covers one.
    expect(button).toHaveClass(variant === 'mini' ? '-top-3' : 'right-0');
    expect(button).toHaveTextContent('');
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is as wide as its stars in the small version, so the cross sits next to them', () => {
    const { container, unmount } = render(input({ variant: 'mini', value: 3 }));
    expect(container.querySelector('fieldset')).toHaveClass('w-fit');
    unmount();
    const big = render(input({ variant: 'sticker', value: 3 }));
    expect(big.container.querySelector('fieldset')).not.toHaveClass('w-fit');
  });

  it('keeps the focus in the group when the button that removes the rating goes away', () => {
    function Harness() {
      const [value, setValue] = useState<Rating | undefined>(3);
      return input({ variant, value, onChange: setValue });
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar valoración' }));
    expect(screen.queryByRole('button', { name: 'Quitar valoración' })).not.toBeInTheDocument();
    expect(radios()[0]).toHaveFocus();
  });

  it('draws the stars as decoration: the radios carry the meaning', () => {
    const { container } = render(input({ variant, value: 2 }));
    const drawings = container.querySelectorAll('[data-filled]');
    expect(drawings).toHaveLength(5);
    drawings.forEach((star) => expect(star).toHaveAttribute('aria-hidden', 'true'));
  });
});

describe('RatingInput legend', () => {
  it('is visible by default', () => {
    render(input());
    expect(screen.getByText('Valoración', { selector: 'legend' })).not.toHaveClass('sr-only');
  });

  it('can be kept for assistive technology only', () => {
    render(input({ hideLegend: true }));
    expect(screen.getByText('Valoración', { selector: 'legend' })).toHaveClass('sr-only');
    expect(screen.getByRole('group', { name: 'Valoración' })).toBeInTheDocument();
  });
});

describe('RatingInput variants', () => {
  it('draws the sticker version as hand-drawn stars and the mini one as plain icons', () => {
    const sticker = render(input({ variant: 'sticker', value: 1 }));
    expect(sticker.container.querySelectorAll('svg[data-filled] path').length).toBe(5);
    sticker.unmount();
    const mini = render(input({ variant: 'mini', value: 1 }));
    expect(mini.container.querySelectorAll('svg.lucide-star').length).toBe(5);
  });

  it('keeps two ratings on a page apart when they have different names', () => {
    render(
      <>
        <RatingInput name="gameplay" legend="Gameplay" value={5} onChange={vi.fn()} />
        <RatingInput name="story" legend="Historia" onChange={vi.fn()} />
      </>,
    );
    const gameplay = within(screen.getByRole('group', { name: 'Gameplay' })).getAllByRole('radio');
    const story = within(screen.getByRole('group', { name: 'Historia' })).getAllByRole('radio');
    expect(gameplay[4]).toBeChecked();
    expect(story.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
  });
});
