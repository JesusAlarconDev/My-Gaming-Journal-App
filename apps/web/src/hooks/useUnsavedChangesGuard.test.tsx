import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Link, RouterProvider, createMemoryRouter } from 'react-router-dom';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';

function Writing({ startDirty }: { startDirty: boolean }) {
  const [dirty, setDirty] = useState(startDirty);
  const guard = useUnsavedChangesGuard(dirty);
  return (
    <div>
      <p>Writing</p>
      <Link to="/elsewhere">Leave</Link>
      <button onClick={() => setDirty(false)}>Save</button>
      {guard.blocked && (
        <div role="alertdialog">
          <button onClick={guard.proceed}>Go on</button>
          <button onClick={guard.reset}>Stay</button>
        </div>
      )}
    </div>
  );
}

function renderGuarded(startDirty: boolean) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Writing startDirty={startDirty} /> },
      { path: '/elsewhere', element: <p>Elsewhere</p> },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('useUnsavedChangesGuard', () => {
  it('lets the player leave when there is nothing to lose', async () => {
    renderGuarded(false);
    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(await screen.findByText('Elsewhere')).toBeInTheDocument();
  });

  it('holds the player back when there are changes, and shows it is blocked', async () => {
    const router = renderGuarded(true);
    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Writing')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('goes where the player was heading when they proceed', async () => {
    renderGuarded(true);
    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Go on' }));
    expect(await screen.findByText('Elsewhere')).toBeInTheDocument();
  });

  it('stays, and holds back the next attempt too, when the player resets', async () => {
    renderGuarded(true);
    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stay' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Writing')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('stops holding the player back once the changes are saved', async () => {
    renderGuarded(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(await screen.findByText('Elsewhere')).toBeInTheDocument();
  });
});
