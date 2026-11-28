import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { inject } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { forgetDefaultUser } from '../services/users.service';

/**
 * Gives the test file its own empty database on the shared in-memory replica set: connected
 * before the first test, emptied before each one, and dropped at the end. Never Atlas.
 */
export function withTestDatabase(): void {
  beforeAll(async () => {
    await connectDatabase(inject('mongoUri'), { dbName: `test-${randomUUID()}` });
  });

  beforeEach(async () => {
    forgetDefaultUser();
    await Promise.all(
      Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
    );
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });
}
