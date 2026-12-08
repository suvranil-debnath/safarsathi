import { PrismaClient } from '@prisma/client';

import { env } from './env.ts';

const globalForPrisma = globalThis as unknown as {
  safarPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.safarPrisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.safarPrisma = prisma;
}
