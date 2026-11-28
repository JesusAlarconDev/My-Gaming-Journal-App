import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs the writes as one MongoDB transaction: all of them happen or none does. An error thrown
 * inside aborts it and reaches the caller; transient conflicts are retried by the driver.
 */
export async function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  return mongoose.connection.transaction(work);
}
