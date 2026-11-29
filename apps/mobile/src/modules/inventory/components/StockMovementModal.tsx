import React, { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StockAvailabilityItem } from '@yasrah/api-client';
import { rawMaterialMovementCreateSchema } from '@yasrah/validation';
import { AppButton, AppInput } from '../../../shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../../shared/tokens';
import type { InventoryMovementType } from '../types/inventory.types';

const MOVEMENT_TYPES: InventoryMovementType[] = ['RECEIPT', 'ISSUE', 'ADJUSTMENT', 'RETURN', 'TRANSFER'];

interface StockMovementModalProps {
  target: StockAvailabilityItem | null;
  isOnline: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    materialId: string;
    movementType: InventoryMovementType;
    quantity: number;
    referenceNo?: string;
    notes?: string;
  }) => Promise<void>;
}

export function StockMovementModal({ target, isOnline, onClose, onSubmit }: StockMovementModalProps) {
  const [movementType, setMovementType] = useState<InventoryMovementType>('ISSUE');
  const [qty, setQty] = useState('1');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async () => {
    if (!target) return;
    const parsed = rawMaterialMovementCreateSchema.safeParse({
      material_id: target.material_id,
      movement_type: movementType,
      quantity: qty,
      reference_no: referenceNo || undefined,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid movement');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        materialId: target.material_id,
        movementType,
        quantity: Number(parsed.data.quantity),
        referenceNo: parsed.data.reference_no,
        notes: parsed.data.notes,
      });
      setQty('1');
      setReferenceNo('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={Boolean(target)} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Record Stock Movement</Text>
          {target && (
            <Text style={styles.subtitle}>
              {target.material_code} · {target.material_name} ({target.unit_of_measure})
            </Text>
          )}
          {!isOnline && (
            <Text style={styles.offlineNote}>Offline mode: movement will be queued locally for sync.</Text>
          )}

          <View style={styles.chipRow}>
            {MOVEMENT_TYPES.map((t) => (
              <Pressable
                key={t}
                onPress={() => setMovementType(t)}
                style={[styles.chip, movementType === t && styles.chipActive]}
              >
                <Text style={[styles.chipText, movementType === t && styles.chipTextActive]}>{t}</Text>
              </Pressable>
            ))}
          </View>

          <AppInput label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" />
          <AppInput label="Reference No" value={referenceNo} onChangeText={setReferenceNo} placeholder="PO / Job Card" />
          <AppInput label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional remarks" />

          <View style={styles.actions}>
            <AppButton title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <AppButton
              title={isOnline ? 'Submit' : 'Queue Offline'}
              variant="primary"
              loading={submitting}
              onPress={handleSave}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.bgBackdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.bgSurface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  title: {
    ...Typography.headingLg,
    color: Colors.textPrimary,
  },
  subtitle: {
    ...Typography.bodySm,
    color: Colors.textSecondary,
  },
  offlineNote: {
    ...Typography.caption,
    color: Colors.warningText,
    backgroundColor: Colors.warningBg,
    padding: Spacing.sm,
    borderRadius: Radii.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.full,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
  },
  chipActive: {
    backgroundColor: Colors.brandPrimaryLight,
    borderColor: Colors.brandPrimary,
  },
  chipText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.brandPrimaryText,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
});
