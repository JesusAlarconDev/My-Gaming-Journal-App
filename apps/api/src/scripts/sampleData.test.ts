import { loginInputSchema, passwordProblems } from '@game-journal/contracts';
import { BookmarkModel } from '../models/Bookmark.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { SessionModel } from '../models/Session.model';
import { UserModel } from '../models/User.model';
import { createAuthService } from '../services/auth.service';
import { hashPassword } from '../services/passwords';
import { createTokens } from '../services/tokens';
import { getUser, updatePreferences } from '../services/users.service';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertEntry, insertGame, insertUser } from '../test/factories';
import {
  DEMO_DISPLAY_NAME,
  DEMO_EMAIL,
  DEMO_PASSWORD,
  emptyJournal,
  ensureDemoAccount,
  removeAccountlessUsers,
  runSeed,
} from './sampleData';

withTestDatabase();

describe('emptyJournal (012 CA 28)', () => {
  it('leaves the player with no games, entries or bookmarks, and keeps their preferences', async () => {
    const userId = (await insertUser())._id;
    const user = userId.toString();
    await updatePreferences(user, { locale: 'en' });
    const own = await insertGame(userId, { title: 'Mi juego propio' });
    const entry = await insertEntry(userId, own._id);
    await insertBookmark(userId, entry._id);
    await insertGame(userId, { title: 'Eliminado', deletedAt: new Date() });

    await emptyJournal(user);
    await emptyJournal(user);

    expect(await GameModel.countDocuments({ userId })).toBe(0);
    expect(await JournalEntryModel.countDocuments({ userId })).toBe(0);
    expect(await BookmarkModel.countDocuments({ userId })).toBe(0);
    expect((await getUser(user)).preferences).toEqual({ locale: 'en' });
  });

  it('does not touch the data of another player', async () => {
    const stranger = (await insertUser({ displayName: 'Stranger' }))._id;
    await insertGame(stranger, { title: 'Ajeno' });
    await emptyJournal((await insertUser())._id.toString());
    expect(await GameModel.countDocuments({ userId: stranger })).toBe(1);
  });
});

describe('runSeed', () => {
  it('refuses to run in production, before connecting', async () => {
    await expect(
      runSeed({
        NODE_ENV: 'production',
        PORT: 3000,
        MONGODB_URI: 'mongodb://never-reached.invalid:27017/journal',
        JWT_SECRET: 'a-test-secret-that-is-long-enough-123',
        IGDB_CLIENT_ID: 'client-id',
        IGDB_CLIENT_SECRET: 'client-secret',
        CLOUDINARY_CLOUD_NAME: 'cloud-name',
        CLOUDINARY_API_KEY: 'api-key',
        CLOUDINARY_API_SECRET: 'api-secret',
        CLOUDINARY_FOLDER: 'game-journal-dev',
      }),
    ).rejects.toThrow('The seed never runs with NODE_ENV=production');
  });
});

describe('the demo account (CA 22)', () => {
  const auth = createAuthService(createTokens('a-test-secret-that-is-long-enough-123'));
  const signIn = (password: string) =>
    auth.login(loginInputSchema.parse({ email: DEMO_EMAIL, password }));

  it('is created with the known password, which meets the rules of a new password', async () => {
    expect(passwordProblems(DEMO_PASSWORD)).toEqual([]);
    const id = await ensureDemoAccount();
    const opened = await signIn(DEMO_PASSWORD);
    expect(opened.user).toMatchObject({ id, email: DEMO_EMAIL, displayName: DEMO_DISPLAY_NAME });
  });

  it('gets its password back and its sessions closed, and keeps its name and language', async () => {
    const id = await ensureDemoAccount();
    await UserModel.updateOne(
      { _id: id },
      { $set: { displayName: 'Robin', passwordHash: await hashPassword('Changed-pass-1') } },
    );
    await updatePreferences(id, { locale: 'en' });
    const opened = await signIn('Changed-pass-1');

    expect(await ensureDemoAccount()).toBe(id);
    expect(await UserModel.countDocuments({ email: DEMO_EMAIL })).toBe(1);
    expect(await SessionModel.countDocuments({ userId: id })).toBe(0);
    await expect(auth.authenticate(opened.accessToken)).rejects.toMatchObject({
      code: 'unauthorized',
    });
    expect((await signIn(DEMO_PASSWORD)).user).toMatchObject({
      displayName: 'Robin',
      preferences: { locale: 'en' },
    });
  });
});

describe('removeAccountlessUsers', () => {
  it('removes the players saved before accounts existed, with all their data', async () => {
    const { insertedId: old } = await UserModel.collection.insertOne({
      displayName: 'Alex',
      createdAt: new Date(),
    });
    const game = await insertGame(old, { title: 'Hades' });
    const entry = await insertEntry(old, game._id);
    await insertBookmark(old, entry._id);
    await SessionModel.create({
      userId: old,
      refreshTokenHash: 'a'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const kept = await insertUser({ email: 'robin@example.com' });
    await insertGame(kept._id, { title: 'Celeste' });

    expect(await removeAccountlessUsers()).toBe(1);
    expect(await UserModel.countDocuments()).toBe(1);
    expect(await GameModel.countDocuments({ userId: old })).toBe(0);
    expect(await JournalEntryModel.countDocuments({ userId: old })).toBe(0);
    expect(await BookmarkModel.countDocuments({ userId: old })).toBe(0);
    expect(await SessionModel.countDocuments({ userId: old })).toBe(0);
    expect(await GameModel.countDocuments({ userId: kept._id })).toBe(1);
  });

  it('does nothing when every player has an account', async () => {
    await insertUser();
    expect(await removeAccountlessUsers()).toBe(0);
    expect(await UserModel.countDocuments()).toBe(1);
  });
});
