import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useDismissTimer } from './useDismissTimer';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('useDismissTimer', () => {
  it('calls onExpire once, when the time is up', () => {
    const onExpire = vi.fn();
    renderHook(() => useDismissTimer({ ms: 10_000, onExpire }));
    tick(9_999);
    expect(onExpire).not.toHaveBeenCalled();
    tick(1);
    expect(onExpire).toHaveBeenCalledOnce();
    tick(60_000);
    expect(onExpire).toHaveBeenCalledOnce();
  });

  it('does not run while it is not active, and starts when it becomes active', () => {
    const onExpire = vi.fn();
    const { rerender } = renderHook(
      ({ active }) => useDismissTimer({ ms: 1_000, onExpire, active }),
      { initialProps: { active: false } },
    );
    tick(5_000);
    expect(onExpire).not.toHaveBeenCalled();
    rerender({ active: true });
    tick(1_000);
    expect(onExpire).toHaveBeenCalledOnce();
  });

  it('does not call onExpire after it is unmounted', () => {
    const onExpire = vi.fn();
    const { unmount } = renderHook(() => useDismissTimer({ ms: 1_000, onExpire }));
    unmount();
    tick(5_000);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('starts again when the key changes', () => {
    const onExpire = vi.fn();
    const { rerender } = renderHook(
      ({ key }) => useDismissTimer({ ms: 1_000, onExpire, resetKey: key }),
      { initialProps: { key: 'a' } },
    );
    tick(800);
    rerender({ key: 'b' });
    tick(800);
    expect(onExpire).not.toHaveBeenCalled();
    tick(200);
    expect(onExpire).toHaveBeenCalledOnce();
  });

  describe('on an element', () => {
    function Notice({ onExpire }: { onExpire: () => void }) {
      const handlers = useDismissTimer({ ms: 10_000, onExpire });
      return (
        <div data-testid="notice" {...handlers}>
          <button>Uno</button>
          <button>Dos</button>
        </div>
      );
    }

    it('waits while the pointer is on it and counts all the time again afterwards', () => {
      const onExpire = vi.fn();
      render(<Notice onExpire={onExpire} />);
      const notice = screen.getByTestId('notice');

      tick(9_000);
      fireEvent.mouseEnter(notice);
      tick(60_000);
      expect(onExpire).not.toHaveBeenCalled();

      fireEvent.mouseLeave(notice);
      tick(9_999);
      expect(onExpire).not.toHaveBeenCalled();
      tick(1);
      expect(onExpire).toHaveBeenCalledOnce();
    });

    it('waits while the focus is inside it and counts all the time again afterwards', () => {
      const onExpire = vi.fn();
      render(<Notice onExpire={onExpire} />);
      const [one] = screen.getAllByRole('button');

      tick(9_000);
      fireEvent.focus(one!);
      tick(60_000);
      expect(onExpire).not.toHaveBeenCalled();

      fireEvent.blur(one!, { relatedTarget: document.body });
      tick(9_999);
      expect(onExpire).not.toHaveBeenCalled();
      tick(1);
      expect(onExpire).toHaveBeenCalledOnce();
    });

    it('stays paused when the focus moves between its own controls', () => {
      const onExpire = vi.fn();
      render(<Notice onExpire={onExpire} />);
      const [one, two] = screen.getAllByRole('button');

      fireEvent.focus(one!);
      fireEvent.blur(one!, { relatedTarget: two });
      fireEvent.focus(two!);
      tick(60_000);
      expect(onExpire).not.toHaveBeenCalled();
    });

    it('keeps waiting while the pointer is on it even if the focus leaves', () => {
      const onExpire = vi.fn();
      render(<Notice onExpire={onExpire} />);
      const notice = screen.getByTestId('notice');
      const [one] = screen.getAllByRole('button');

      fireEvent.mouseEnter(notice);
      fireEvent.focus(one!);
      fireEvent.blur(one!, { relatedTarget: null });
      tick(60_000);
      expect(onExpire).not.toHaveBeenCalled();
    });
  });
});
