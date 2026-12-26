const READ_ATTEMPTS = 3;

/**
 * Repeats a read that SQL Server was too slow to answer. When Windows is short
 * of memory it moves SQL Server's out to disk; the first read brings it back, so
 * the next one is usually quick. Only for reading: a write must not be repeated.
 */
export async function readPatiently<T>(read: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await read();
    } catch (err) {
      if (attempt === READ_ATTEMPTS || (err as { code?: string }).code !== 'ETIMEOUT') throw err;
    }
  }
}
