import * as Crypto from 'expo-crypto';
import { draftRepository } from '../../database/repositories/draft-repository';
import type { DraftStatus, OfflineDraftRow } from '../../database/schema';

export interface ParsedDraft<T = Record<string, unknown>> {
  draftId: string;
  entityType: string;
  targetEntityId: string | null;
  data: T;
  formStep: string | null;
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
}

function toParsedDraft<T>(row: OfflineDraftRow): ParsedDraft<T> {
  return {
    draftId: row.draft_id,
    entityType: row.entity_type,
    targetEntityId: row.target_entity_id,
    data: JSON.parse(row.draft_json) as T,
    formStep: row.form_step,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const draftManager = {
  async saveDraft<T extends Record<string, unknown>>(params: {
    draftId?: string;
    entityType: string;
    targetEntityId?: string | null;
    data: T;
    formStep?: string;
    status?: DraftStatus;
  }): Promise<ParsedDraft<T>> {
    const draftId = params.draftId ?? `draft-${Crypto.randomUUID()}`;
    const saved = await draftRepository.saveDraft({
      draftId,
      entityType: params.entityType,
      targetEntityId: params.targetEntityId ?? null,
      draftData: params.data,
      formStep: params.formStep ?? null,
      status: params.status ?? 'DRAFT',
    });
    return toParsedDraft<T>(saved);
  },

  async getDraft<T = Record<string, unknown>>(draftId: string): Promise<ParsedDraft<T> | null> {
    const row = await draftRepository.getDraft(draftId);
    return row ? toParsedDraft<T>(row) : null;
  },

  async listDrafts<T = Record<string, unknown>>(entityType?: string): Promise<ParsedDraft<T>[]> {
    const rows = await draftRepository.listDrafts(entityType);
    return rows.map((row) => toParsedDraft<T>(row));
  },

  async markReadyForSync<T extends Record<string, unknown>>(
    draftId: string,
    entityType: string,
    data: T,
    targetEntityId?: string | null
  ): Promise<ParsedDraft<T>> {
    return this.saveDraft({
      draftId,
      entityType,
      targetEntityId,
      data,
      status: 'READY_FOR_SYNC',
    });
  },

  async discardDraft(draftId: string): Promise<void> {
    await draftRepository.deleteDraft(draftId);
  },
};
