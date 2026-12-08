import { Prisma, PrismaClient } from "@prisma/client";
import {
  DbLoadBalancer,
  parseReplicaUrls,
  primaryDbContext,
  withPrimaryDb,
} from "./db-load-balancer";

const logLevels: Prisma.LogLevel[] =
  process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"];

function createPrismaStack() {
  const primaryClient = new PrismaClient({
    log: logLevels,
  });

  const replicaUrls = parseReplicaUrls(
    process.env.DATABASE_REPLICA_URLS,
    process.env.DATABASE_URL
  );

  const loadBalancer = new DbLoadBalancer(
    process.env.DATABASE_URL,
    replicaUrls,
    logLevels
  );

  const extendedClient = primaryClient.$extends({
    name: "agri-db-read-write-load-balancer",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (model && loadBalancer.isReadOperation(operation)) {
            return loadBalancer.executeRead(model, operation, args, () =>
              query(args)
            );
          }

          loadBalancer.recordPrimaryWrite();
          return query(args);
        },
      },
    },
  });

  // Ensure both interactive and array `$transaction(...)` always execute on primary
  // and keep `primaryDbContext` active while lazy PrismaPromises resolve.
  const rawPrimaryTransaction = primaryClient.$transaction.bind(primaryClient);
  const proxiedClient = new Proxy(extendedClient, {
    get(target, prop, receiver) {
      if (prop === "$transaction") {
        return function wrappedTransaction(
          arg: unknown,
          options?: unknown
        ): unknown {
          if (typeof arg === "function") {
            const txCallback = arg as (tx: Prisma.TransactionClient) => Promise<unknown>;
            return rawPrimaryTransaction(
              (tx) =>
                primaryDbContext.run(true, async () => await txCallback(tx)),
              options as never
            );
          }
          return primaryDbContext.run(
            true,
            async () => await rawPrimaryTransaction(arg as never, options as never)
          );
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  return {
    primaryClient,
    loadBalancer,
    client: proxiedClient as unknown as PrismaClient,
  };
}

type PrismaStack = ReturnType<typeof createPrismaStack>;

const globalForPrisma = globalThis as unknown as {
  prismaStack: PrismaStack | undefined;
};

/**
 * Prisma Client Singleton dengan Read/Write Load Balancer & Automatic Failover.
 *
 * - Operasi WRITE dan `$transaction` selalu diarahkan ke database utama (`DATABASE_URL`).
 * - Operasi READ didistribusikan secara round-robin ke replica (`DATABASE_REPLICA_URLS`)
 *   dengan circuit breaker dan fallback otomatis ke database utama jika replica bermasalah.
 * - Jika `DATABASE_REPLICA_URLS` tidak diset, seluruh trafik langsung ke database utama.
 */
const stack = globalForPrisma.prismaStack ?? createPrismaStack();
globalForPrisma.prismaStack = stack;

export const prisma = stack.client;
export const prismaPrimary = stack.primaryClient;
export const dbLoadBalancer = stack.loadBalancer;
export { withPrimaryDb };
