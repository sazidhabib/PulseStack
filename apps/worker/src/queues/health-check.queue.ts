import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { DbClient, monitors, eq } from '@pulsestack/db';
import { QUEUE_NAMES, HealthCheckJobData } from '@pulsestack/shared';

export function createHealthCheckQueue(connection: IORedis): Queue<HealthCheckJobData> {
  return new Queue<HealthCheckJobData>(QUEUE_NAMES.HEALTH_CHECK, {
    connection,
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: {
        age: 86400,
      },
    },
  });
}

export async function scheduleHealthCheck(
  queue: Queue<HealthCheckJobData>,
  monitor: {
    id: string;
    orgId: string;
    url: string;
    method: 'GET' | 'HEAD';
    timeout: number;
    expectedStatus: number;
    intervalSeconds: number;
    headers?: Record<string, string>;
  }
): Promise<void> {
  await removeHealthCheck(queue, monitor.id);

  await queue.add(
    'ping',
    {
      monitorId: monitor.id,
      orgId: monitor.orgId,
      url: monitor.url,
      method: monitor.method,
      timeout: monitor.timeout,
      expectedStatus: monitor.expectedStatus,
      headers: monitor.headers,
    },
    {
      jobId: `monitor:${monitor.id}`,
      repeat: {
        every: Math.max(10, monitor.intervalSeconds) * 1000,
        immediately: true,
      },
    }
  );
}

/**
 * Ensures all active monitors in PostgreSQL have repeatable BullMQ jobs in Redis
 * on worker startup (e.g. after container rebuild, Redis restart, or DB seed).
 */
export async function syncActiveMonitors(
  db: DbClient,
  queue: Queue<HealthCheckJobData>
): Promise<number> {
  const activeMonitors = await db
    .select()
    .from(monitors)
    .where(eq(monitors.isActive, true));

  const existingJobs = await queue.getRepeatableJobs();
  const activeIds = new Set(activeMonitors.map((m) => m.id));

  // Clean up repeatable jobs for deleted or paused monitors
  for (const job of existingJobs) {
    const idMatch = job.id?.startsWith('monitor:') ? job.id.replace('monitor:', '') : null;
    if (idMatch && !activeIds.has(idMatch)) {
      await queue.removeRepeatableByKey(job.key);
    }
  }

  let syncedCount = 0;
  for (const mon of activeMonitors) {
    const alreadyScheduled = existingJobs.some(
      (job) => job.id === `monitor:${mon.id}` || job.key.includes(mon.id)
    );
    if (!alreadyScheduled) {
      await scheduleHealthCheck(queue, {
        id: mon.id,
        orgId: mon.orgId,
        url: mon.url,
        method: mon.method as 'GET' | 'HEAD',
        timeout: mon.timeout,
        expectedStatus: mon.expectedStatus,
        intervalSeconds: mon.intervalSeconds,
        headers: (mon.headers as Record<string, string>) || undefined,
      });
      syncedCount += 1;
    }
  }

  return syncedCount;
}

export async function removeHealthCheck(
  queue: Queue<HealthCheckJobData>,
  monitorId: string
): Promise<void> {
  const repeatableJobs = await queue.getRepeatableJobs();
  for (const job of repeatableJobs) {
    if (job.id === `monitor:${monitorId}` || job.key.includes(monitorId)) {
      await queue.removeRepeatableByKey(job.key);
    }
  }
}
