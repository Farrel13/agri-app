import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma, PrismaClient } from "@prisma/client";

export type ReplicaCircuitState = "HEALTHY" | "OPEN" | "HALF_OPEN";

export interface ReplicaNodeState {
  id: string;
  label: string;
  url: string;
  client: PrismaClient;
  consecutiveFailures: number;
  circuitGeneration: number;
  totalReads: number;
  totalFailures: number;
  cooldownUntil: number;
  lastErrorAt: number | null;
}

export interface DbLoadBalancerMetrics {
  mode: "READ_WRITE_SPLIT" | "PRIMARY_ONLY";
  primaryLabel: string;
  replicaCount: number;
  healthyReplicaCount: number;
  stats: {
    primaryReads: number;
    primaryWrites: number;
    replicaReads: number;
    failovers: number;
    primaryFallbacks: number;
  };
  replicas: Array<{
    id: string;
    label: string;
    state: ReplicaCircuitState;
    consecutiveFailures: number;
    totalReads: number;
    totalFailures: number;
    cooldownRemainingMs: number;
  }>;
}

const READ_OPERATIONS = new Set<string>([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

const TRANSIENT_PRISMA_ERROR_CODES = new Set<string>([
  "P1000", // Authentication failed (node misconfigured / rotated)
  "P1001", // Can't reach database server
  "P1002", // Database server timed out
  "P1008", // Operations timed out
  "P1017", // Server has closed the connection
  "P2024", // Timed out fetching a new connection from the connection pool
]);

const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 30_000;

/**
 * AsyncLocalStorage flag to force all reads inside an interactive transaction
 * or explicit `withPrimaryDb()` block onto the primary database connection.
 */
export const primaryDbContext = new AsyncLocalStorage<boolean>();

export function withPrimaryDb<T>(fn: () => Promise<T>): Promise<T> {
  return primaryDbContext.run(true, async () => await fn());
}

/**
 * Safely masks credentials and query parameters from a PostgreSQL connection URL
 * for logging and health-check responses.
 */
export function maskDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return "unconfigured";
  try {
    const parsed = new URL(rawUrl);
    const port = parsed.port ? `:${parsed.port}` : "";
    const dbName = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
    return `${parsed.hostname}${port}${dbName}`;
  } catch {
    return "invalid-url";
  }
}

/**
 * Parses and validates comma-separated replica URLs from DATABASE_REPLICA_URLS.
 * Filters out invalid protocols, blank entries, duplicates, and any URL identical to primary.
 */
export function parseReplicaUrls(
  replicaEnv: string | undefined,
  primaryUrl: string | undefined
): string[] {
  if (!replicaEnv) return [];

  const seen = new Set<string>();
  const normalizedPrimary = primaryUrl?.trim();
  if (normalizedPrimary) {
    seen.add(normalizedPrimary);
  }

  const validUrls: string[] = [];
  for (const entry of replicaEnv.split(",")) {
    const candidate = entry.trim();
    if (!candidate || seen.has(candidate)) continue;

    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
        continue;
      }
      seen.add(candidate);
      validUrls.push(candidate);
    } catch {
      // Ignore malformed URLs safely instead of crashing startup
    }
  }

  return validUrls;
}

/**
 * Determines whether an error thrown by a replica query indicates a connection/node
 * failure (eligible for failover) rather than an application/data error (e.g. P2025).
 */
export function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    return true;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return TRANSIENT_PRISMA_ERROR_CODES.has(error.code);
  }

  const maybeCode = (error as { code?: unknown }).code;
  if (typeof maybeCode === "string" && TRANSIENT_PRISMA_ERROR_CODES.has(maybeCode)) {
    return true;
  }

  const message =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown }).message === "string"
        ? String((error as { message: unknown }).message)
        : "";

  return /ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|Can't reach database server|Server has closed the connection|Connection terminated unexpectedly/i.test(
    message
  );
}

export class DbLoadBalancer {
  private readonly primaryLabel: string;
  private readonly replicas: ReplicaNodeState[];
  private readonly inFlightProbes = new Map<string, Promise<unknown>>();
  private roundRobinCursor = 0;

  private readonly stats = {
    primaryReads: 0,
    primaryWrites: 0,
    replicaReads: 0,
    failovers: 0,
    primaryFallbacks: 0,
  };

  constructor(
    primaryUrl: string | undefined,
    replicaUrls: string[],
    logLevels: Prisma.LogLevel[]
  ) {
    this.primaryLabel = maskDatabaseUrl(primaryUrl);
    this.replicas = replicaUrls.map((url, index) => ({
      id: `replica-${index + 1}`,
      label: maskDatabaseUrl(url),
      url,
      client: new PrismaClient({
        datasources: { db: { url } },
        log: logLevels,
      }),
      consecutiveFailures: 0,
      circuitGeneration: 0,
      totalReads: 0,
      totalFailures: 0,
      cooldownUntil: 0,
      lastErrorAt: null,
    }));
  }

  hasReplicas(): boolean {
    return this.replicas.length > 0;
  }

  recordPrimaryWrite(): void {
    this.stats.primaryWrites += 1;
  }

  recordPrimaryRead(): void {
    this.stats.primaryReads += 1;
  }

  private getNodeState(node: ReplicaNodeState, now: number): ReplicaCircuitState {
    if (node.cooldownUntil > now) {
      return "OPEN";
    }
    if (node.consecutiveFailures >= FAILURE_THRESHOLD) {
      return "HALF_OPEN";
    }
    return "HEALTHY";
  }

  /**
   * Returns replica candidates in round-robin order, skipping nodes whose
   * circuit breaker is currently OPEN.
   */
  private getCandidateReplicas(now: number): ReplicaNodeState[] {
    const count = this.replicas.length;
    if (count === 0) return [];

    const startIndex = this.roundRobinCursor % count;
    this.roundRobinCursor = (this.roundRobinCursor + 1) % count;

    const candidates: ReplicaNodeState[] = [];
    for (let offset = 0; offset < count; offset += 1) {
      const node = this.replicas[(startIndex + offset) % count];
      if (this.getNodeState(node, now) !== "OPEN") {
        candidates.push(node);
      }
    }
    return candidates;
  }

  private markSuccess(node: ReplicaNodeState, attemptGeneration: number): void {
    node.totalReads += 1;
    this.stats.replicaReads += 1;

    // Only close/reset circuit if no newer failure opened it while this read was in flight
    if (attemptGeneration === node.circuitGeneration) {
      node.consecutiveFailures = 0;
      node.cooldownUntil = 0;
    }
  }

  private markFailure(node: ReplicaNodeState, now: number): void {
    node.consecutiveFailures += 1;
    node.totalFailures += 1;
    node.lastErrorAt = now;
    this.stats.failovers += 1;

    if (node.consecutiveFailures >= FAILURE_THRESHOLD) {
      node.circuitGeneration += 1;
      node.cooldownUntil = now + COOLDOWN_MS;
    }
  }

  /**
   * Executes a read operation against load-balanced replicas with automatic
   * failover to the next replica and graceful fallback to the primary database.
   */
  async executeRead<T>(
    model: string,
    operation: string,
    args: unknown,
    primaryFallback: () => Promise<T>
  ): Promise<T> {
    if (this.replicas.length === 0 || primaryDbContext.getStore() === true) {
      this.recordPrimaryRead();
      return primaryFallback();
    }

    const delegateKey = model.charAt(0).toLowerCase() + model.slice(1);
    const now = Date.now();
    const candidates = this.getCandidateReplicas(now);

    for (const node of candidates) {
      // Recheck circuit state right before attempting in case concurrent requests opened it
      if (this.getNodeState(node, Date.now()) === "OPEN") {
        continue;
      }

      const delegate = (node.client as unknown as Record<string, unknown>)[
        delegateKey
      ] as Record<string, ((input: unknown) => Promise<T>) | undefined> | undefined;

      const handler = delegate?.[operation];
      if (typeof handler !== "function") {
        // Unknown delegate/operation on replica -> fallback safely to primary
        this.stats.primaryFallbacks += 1;
        this.recordPrimaryRead();
        return primaryFallback();
      }

      const attemptGeneration = node.circuitGeneration;
      try {
        const result = await handler.call(delegate, args);
        this.markSuccess(node, attemptGeneration);
        return result;
      } catch (error) {
        if (!isTransientDbError(error)) {
          // Application/query error (e.g., P2025 not found) -> rethrow without failover
          throw error;
        }
        this.markFailure(node, Date.now());
      }
    }

    // All replicas were OPEN or failed with transient errors -> fall back to primary
    this.stats.primaryFallbacks += 1;
    this.recordPrimaryRead();
    return primaryFallback();
  }

  isReadOperation(operation: string): boolean {
    return READ_OPERATIONS.has(operation);
  }

  getStatus(): DbLoadBalancerMetrics {
    const now = Date.now();
    const replicaSnapshots = this.replicas.map((node) => {
      const state = this.getNodeState(node, now);
      return {
        id: node.id,
        label: node.label,
        state,
        consecutiveFailures: node.consecutiveFailures,
        totalReads: node.totalReads,
        totalFailures: node.totalFailures,
        cooldownRemainingMs:
          node.cooldownUntil > now ? node.cooldownUntil - now : 0,
      };
    });

    const healthyReplicaCount = replicaSnapshots.filter(
      (r) => r.state === "HEALTHY"
    ).length;

    return {
      mode: this.replicas.length > 0 ? "READ_WRITE_SPLIT" : "PRIMARY_ONLY",
      primaryLabel: this.primaryLabel,
      replicaCount: this.replicas.length,
      healthyReplicaCount,
      stats: { ...this.stats },
      replicas: replicaSnapshots,
    };
  }

  /**
   * Probes primary and all configured replicas with a lightweight `SELECT 1` query.
   */
  async probeClusterHealth(primaryClient: PrismaClient, timeoutMs = 4000) {
    const probeNode = async (client: PrismaClient, id: string, label: string) => {
      const startedAt = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        // Deduplicate in-flight probes per node so stalled DBs cannot accumulate SELECT 1 pool slots
        let probePromise = this.inFlightProbes.get(id);
        if (!probePromise) {
          probePromise = client.$queryRaw`SELECT 1`.finally(() => {
            this.inFlightProbes.delete(id);
          });
          this.inFlightProbes.set(id, probePromise);
        }

        await Promise.race([
          probePromise,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`Health check timeout (${timeoutMs}ms)`)),
              timeoutMs
            );
          }),
        ]);
        return {
          id,
          label,
          reachable: true,
          latencyMs: Date.now() - startedAt,
        };
      } catch {
        return {
          id,
          label,
          reachable: false,
          latencyMs: Date.now() - startedAt,
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    const [primary, ...replicas] = await Promise.all([
      probeNode(primaryClient, "primary", this.primaryLabel),
      ...this.replicas.map((node) => probeNode(node.client, node.id, node.label)),
    ]);

    return {
      primary,
      replicas,
      loadBalancer: this.getStatus(),
    };
  }
}
