import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { dictionaries } from '@/lib/i18n';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { renderView } from '@/test/renderRoutes';
import { ProfilePage } from './ProfilePage';

afterEach(() => vi.restoreAllMocks());

const { es, en } = dictionaries;

async function languageGroup(legend: string = es.profile.language.legend) {
  return screen.findByRole('group', { name: legend });
}

describe('Profile: language', () => {
  it('offers Español and English, each in its own language, with the active one chosen', async () => {
    useFastServices();
    renderView(<ProfilePage />);
    expect(await screen.findByRole('region', { name: es.profile.language.title })).toBeVisible();
    const group = await languageGroup();
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(within(group).getByRole('radio', { name: 'Español' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'English' })).not.toBeChecked();
    expect(within(group).getByText('English')).toHaveAttribute('lang', 'en');
    expect(within(group).getByText('Español')).toHaveAttribute('lang', 'es');
  });

  it('changes the language at once, saves it and says so in the new language', async () => {
    const { fast } = useFastServices();
    renderView(<ProfilePage />);
    const english = within(await languageGroup()).getByRole('radio', { name: 'English' });
    english.focus();
    fireEvent.click(english);

    expect(await screen.findByRole('heading', { name: en.profile.language.title })).toBeVisible();
    expect(await screen.findByText(en.profile.language.changed)).toBeInTheDocument();
    const group = await languageGroup(en.profile.language.legend);
    expect(within(group).getByRole('radio', { name: 'English' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'English' })).toHaveFocus();
    expect(document.documentElement.lang).toBe('en');
    expect((await fast.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
  });

  it('goes back to the language there was and warns when it cannot be saved', async () => {
    useFastServices();
    vi.spyOn(services.users, 'updatePreferences').mockRejectedValue(new Error('boom'));
    renderView(<ProfilePage />);
    fireEvent.click(within(await languageGroup()).getByRole('radio', { name: 'English' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(es.profile.language.error);
    const group = await languageGroup();
    expect(within(group).getByRole('radio', { name: 'Español' })).toBeChecked();
    expect(document.documentElement.lang).toBe('es');
  });

  it('keeps the language when the sample data is restored', async () => {
    const { fast } = useFastServices();
    renderView(<ProfilePage />);
    fireEvent.click(within(await languageGroup()).getByRole('radio', { name: 'English' }));
    await screen.findByText(en.profile.language.changed);

    fireEvent.click(screen.getByRole('button', { name: en.sampleData.reset }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: en.sampleData.confirm }),
    );
    expect(await screen.findByText(en.sampleData.done)).toBeInTheDocument();
    await waitFor(async () =>
      expect((await fast.users.getCurrentUser()).preferences).toEqual({ locale: 'en' }),
    );
    expect(
      within(await languageGroup(en.profile.language.legend)).getByRole('radio', {
        name: 'English',
      }),
    ).toBeChecked();
  });
});
