import { mesApi } from '../../api/client';
import { cacheRepository, type CacheUpsertItem } from '../../database/repositories/cache-repository';
import { metadataRepository } from '../../database/repositories/metadata-repository';

export const pullService = {
  async pullIncremental(): Promise<{ appliedChanges: number; latestCursor: number }> {
    let cursor = await metadataRepository.getLastCursor();
    let totalChanges = 0;

    if (cursor === 0) {
      await this.hydrateSnapshot();
    }

    let hasMore = true;
    let guard = 0;
    while (hasMore && guard < 20) {
      guard++;
      const res = await mesApi.sync.pull(cursor, 100);
      const data = res.data;

      if (data.changes.length > 0) {
        const upserts: CacheUpsertItem[] = [];
        for (const change of data.changes) {
          if (change.operation === 'DELETE') {
            await cacheRepository.markDeleted(change.entity_type, change.entity_id, change.changed_at);
          } else if (change.record) {
            upserts.push({
              entityType: change.entity_type,
              entityId: change.entity_id,
              record: change.record,
              version: change.version,
              updatedAt: change.changed_at,
            });
          }
        }
        await cacheRepository.bulkUpsert(upserts);
        totalChanges += data.changes.length;
      }

      cursor = data.next_cursor;
      hasMore = data.has_more;
      await metadataRepository.setLastCursor(cursor);
    }

    return { appliedChanges: totalChanges, latestCursor: cursor };
  },

  async hydrateSnapshot(): Promise<void> {
    const [ordersRes, workflowsRes, customersRes, projectsRes, productsRes, workCentersRes, notifRes] =
      await Promise.all([
        mesApi.records.list({ page: 1, page_size: 50 }),
        mesApi.workflows.list(),
        mesApi.customers.list(),
        mesApi.projects.list(),
        mesApi.products.list(),
        mesApi.workCenters.list(true),
        mesApi.notifications.list(1, 30),
      ]);

    const items: CacheUpsertItem[] = [
      ...ordersRes.data.items.map((o) => ({
        entityType: 'production_order',
        entityId: o.id,
        record: o as unknown as Record<string, unknown>,
        version: o.version,
        updatedAt: o.created_at,
      })),
      ...workflowsRes.data.map((w) => ({
        entityType: 'workflow',
        entityId: w.job_card_id,
        record: w as unknown as Record<string, unknown>,
        version: w.version,
        updatedAt: w.created_at,
      })),
      ...customersRes.data.map((c) => ({
        entityType: 'customer',
        entityId: c.id,
        record: c as unknown as Record<string, unknown>,
        version: c.version,
        updatedAt: c.created_at,
      })),
      ...projectsRes.data.map((p) => ({
        entityType: 'project',
        entityId: p.id,
        record: p as unknown as Record<string, unknown>,
        version: p.version,
        updatedAt: p.created_at,
      })),
      ...productsRes.data.map((pr) => ({
        entityType: 'product',
        entityId: pr.id,
        record: pr as unknown as Record<string, unknown>,
        version: pr.version,
        updatedAt: pr.created_at,
      })),
      ...workCentersRes.data.map((wc) => ({
        entityType: 'work_center',
        entityId: wc.id,
        record: wc as unknown as Record<string, unknown>,
        version: wc.version,
        updatedAt: wc.created_at,
      })),
      ...notifRes.data.items.map((n) => ({
        entityType: 'notification',
        entityId: n.id,
        record: n as unknown as Record<string, unknown>,
        version: 1,
        updatedAt: n.created_at,
      })),
    ];

    await cacheRepository.bulkUpsert(items);
  },
};
