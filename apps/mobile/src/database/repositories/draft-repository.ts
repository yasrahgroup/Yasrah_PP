import { getDatabase } from '../client';
import type { DraftStatus, OfflineDraftRow } from '../schema';

export const draftRepository = {
  async saveDraft(input: {
    draftId: string;
    entityType: string;
    targetEntityId?: string | null;
    draftData: Record<string, unknown>;
    formStep?: string | null;
    status?: DraftStatus;
  }): Promise<OfflineDraftRow> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    const status = input.status ?? 'DRAFT';
    const json = JSON.stringify(input.draftData);

    await db.runAsync(
      `INSERT INTO offline_drafts (draft_id, entity_type, target_entity_id, draft_json, form_step, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(draft_id) DO UPDATE SET
         target_entity_id = excluded.target_entity_id,
         draft_json = excluded.draft_json,
         form_step = excluded.form_step,
         status = excluded.status,
         updated_at = excluded.updated_at`,
      input.draftId,
      input.entityType,
      input.targetEntityId ?? null,
      json,
      input.formStep ?? null,
      status,
      now,
      now
    );

    const saved = await db.getFirstAsync<OfflineDraftRow>(
      'SELECT * FROM offline_drafts WHERE draft_id = ?',
      input.draftId
    );
    return saved!;
  },

  async getDraft(draftId: string): Promise<OfflineDraftRow | null> {
    const db = await getDatabase();
    return db.getFirstAsync<OfflineDraftRow>('SELECT * FROM offline_drafts WHERE draft_id = ?', draftId);
  },

  async listDrafts(entityType?: string): Promise<OfflineDraftRow[]> {
    const db = await getDatabase();
    if (entityType) {
      return db.getAllAsync<OfflineDraftRow>(
        'SELECT * FROM offline_drafts WHERE entity_type = ? ORDER BY updated_at DESC',
        entityType
      );
    }
    return db.getAllAsync<OfflineDraftRow>('SELECT * FROM offline_drafts ORDER BY updated_at DESC');
  },

  async deleteDraft(draftId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM offline_drafts WHERE draft_id = ?', draftId);
  },
};
