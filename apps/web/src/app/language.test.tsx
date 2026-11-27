import { fireEvent, screen, within } from '@testing-library/react';
import { dictionaries } from '@/lib/i18n';
import { useFastServices } from '@/test/fastServices';
import { renderRoutes } from '@/test/renderRoutes';
import { routes } from './routes';

afterEach(() => vi.restoreAllMocks());

const { es, en } = dictionaries;

const mainNav = () => screen.getAllByRole('navigation', { name: en.nav.label })[0]!;

async function switchToEnglish() {
  const group = await screen.findByRole('group', { name: es.profile.language.legend });
  fireEvent.click(within(group).getByRole('radio', { name: 'English' }));
  await screen.findByText(en.profile.language.changed);
}

describe('changing the language', () => {
  it('turns the whole app into English without reloading', async () => {
    useFastServices();
    const { router } = renderRoutes(routes, { initialEntries: ['/profile'] });
    await screen.findByText(es.app.greeting.replace('{name}', 'Alex'));
    await switchToEnglish();

    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('heading', { level: 1, name: en.nav.profile })).toBeVisible();
    expect(document.title).toBe(`${en.nav.profile} · Game Journal`);
    expect(screen.getByText(en.app.greeting.replace('{name}', 'Alex'))).toBeVisible();

    fireEvent.click(within(mainNav()).getByRole('link', { name: en.nav.dashboard }));
    expect(await screen.findByRole('heading', { level: 1, name: en.nav.dashboard })).toBeVisible();
    expect(document.title).toBe(`${en.nav.dashboard} · Game Journal`);

    fireEvent.click(within(mainNav()).getByRole('link', { name: en.nav.journal }));
    expect(await screen.findByRole('heading', { level: 1, name: en.nav.journal })).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(en.book.cover.open) }));
    expect(await screen.findByRole('heading', { name: en.book.index.title })).toBeVisible();

    await router.navigate('/collection?status=playing&sort=title-asc');
    expect(await screen.findByRole('heading', { level: 1, name: en.nav.collection })).toBeVisible();
    expect(router.state.location.search).toBe('?status=playing&sort=title-asc');
    expect(document.documentElement.lang).toBe('en');
  });

  it('keeps what the Collection was showing when coming back to it', async () => {
    useFastServices();
    const { router } = renderRoutes(routes, {
      initialEntries: ['/collection?status=playing', '/profile'],
      initialIndex: 1,
    });
    await screen.findByText(es.app.greeting.replace('{name}', 'Alex'));
    await switchToEnglish();

    await router.navigate(-1);
    expect(await screen.findByRole('heading', { level: 1, name: en.nav.collection })).toBeVisible();
    expect(router.state.location.search).toBe('?status=playing');
  });

  it('is offered only on the profile', async () => {
    useFastServices();
    const { router } = renderRoutes(routes, { initialEntries: ['/'] });
    await screen.findByText(es.app.greeting.replace('{name}', 'Alex'));
    for (const path of ['/', '/journal', '/collection', '/collection/game-hades', '/nope']) {
      await router.navigate(path);
      await screen.findAllByRole('heading', { level: 1 });
      expect(screen.queryByRole('group', { name: es.profile.language.legend })).toBeNull();
      expect(screen.queryByRole('radio', { name: 'English' })).toBeNull();
    }
    await router.navigate('/profile');
    expect(await screen.findByRole('group', { name: es.profile.language.legend })).toBeVisible();
  });
});
