import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { CustomerResponse, ProductionOrderResponse, ProductResponse } from '@yasrah/api-client';
import { productionOrderCreateSchema, productionOrderUpdateSchema } from '@yasrah/validation';
import { cacheRepository } from '../../src/database/repositories/cache-repository';
import { draftManager } from '../../src/offline-sync/queue/draft-manager';
import { queueManager } from '../../src/offline-sync/queue/queue-manager';
import { mesApi } from '../../src/api/client';
import { useAppStore } from '../../src/shared/useAppStore';
import { AppButton, AppCard, AppInput } from '../../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../src/shared/tokens';

export default function OrderFormScreen() {
  const { id, draftId } = useLocalSearchParams<{ id?: string; draftId?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [existingOrder, setExistingOrder] = useState<ProductionOrderResponse | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [glassSpec, setGlassSpec] = useState('6mm Clear Tempered');
  const [widthMm, setWidthMm] = useState('1200');
  const [heightMm, setHeightMm] = useState('2400');
  const [quantity, setQuantity] = useState('10');
  const [deliveryDate, setDeliveryDate] = useState('2026-12-31');
  const [drawingRef, setDrawingRef] = useState('');
  const [instructions, setInstructions] = useState('');
  const [activeDraftId, setActiveDraftId] = useState<string | undefined>(draftId);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const customersQuery = useQuery<CustomerResponse[]>({
    queryKey: ['customers'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.customers.list();
          return res.data;
        } catch {
          // Offline fallback
        }
      }
      return cacheRepository.listByType<CustomerResponse>('customer');
    },
  });

  const productsQuery = useQuery<ProductResponse[]>({
    queryKey: ['products'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.products.list();
          return res.data;
        } catch {
          // Offline fallback
        }
      }
      return cacheRepository.listByType<ProductResponse>('product');
    },
  });

  useEffect(() => {
    if (id) {
      void (async () => {
        const cached = await cacheRepository.getById<ProductionOrderResponse>('production_order', id);
        if (cached) {
          setExistingOrder(cached);
          setCustomerId(cached.customer_id);
          setProductId(cached.product_id);
          setGlassSpec(cached.glass_spec);
          setWidthMm(String(cached.width_mm));
          setHeightMm(String(cached.height_mm));
          setQuantity(String(cached.quantity));
          setDeliveryDate(cached.delivery_date);
          setDrawingRef(cached.drawing_ref ?? '');
          setInstructions(cached.instructions ?? '');
        }
      })();
    } else if (draftId) {
      void (async () => {
        const draft = await draftManager.getDraft<Record<string, unknown>>(draftId);
        if (draft) {
          setCustomerId(String(draft.data.customer_id ?? ''));
          setProductId(String(draft.data.product_id ?? ''));
          setGlassSpec(String(draft.data.glass_spec ?? '6mm Clear Tempered'));
          setWidthMm(String(draft.data.width_mm ?? '1200'));
          setHeightMm(String(draft.data.height_mm ?? '2400'));
          setQuantity(String(draft.data.quantity ?? '10'));
          setDeliveryDate(String(draft.data.delivery_date ?? '2026-12-31'));
          setDrawingRef(String(draft.data.drawing_ref ?? ''));
          setInstructions(String(draft.data.instructions ?? ''));
        }
      })();
    }
  }, [id, draftId]);

  useEffect(() => {
    if (!customerId && customersQuery.data?.[0]) {
      setCustomerId(customersQuery.data[0].id);
    }
  }, [customerId, customersQuery.data]);

  useEffect(() => {
    if (!productId && productsQuery.data?.[0]) {
      setProductId(productsQuery.data[0].id);
    }
  }, [productId, productsQuery.data]);

  const saveLocalDraft = async () => {
    const saved = await draftManager.saveDraft({
      draftId: activeDraftId,
      entityType: 'production_order',
      targetEntityId: existingOrder?.id ?? null,
      data: {
        customer_id: customerId,
        product_id: productId,
        glass_spec: glassSpec,
        width_mm: Number(widthMm),
        height_mm: Number(heightMm),
        quantity: Number(quantity),
        delivery_date: deliveryDate,
        drawing_ref: drawingRef,
        instructions,
      },
      status: 'DRAFT',
    });
    setActiveDraftId(saved.draftId);
    Alert.alert('Draft Saved', 'Saved offline to SQLite. You can resume or submit anytime.');
  };

  const handleSubmit = async () => {
    setFieldError(null);
    setSubmitting(true);
    try {
      if (existingOrder) {
        const parsed = productionOrderUpdateSchema.safeParse({
          glass_spec: glassSpec,
          width_mm: widthMm,
          height_mm: heightMm,
          quantity,
          delivery_date: deliveryDate,
          drawing_ref: drawingRef || undefined,
          instructions: instructions || undefined,
          expected_version: existingOrder.version,
        });
        if (!parsed.success) {
          setFieldError(parsed.error.issues[0]?.message ?? 'Invalid input');
          return;
        }
        if (isOnline) {
          await mesApi.records.update(existingOrder.id, parsed.data);
        } else {
          await queueManager.enqueueOperation({
            operationType: 'UPDATE_ORDER',
            entityType: 'production_order',
            entityId: existingOrder.id,
            expectedVersion: existingOrder.version,
            payload: parsed.data as unknown as Record<string, unknown>,
          });
          await refreshSyncStats();
        }
      } else {
        const parsed = productionOrderCreateSchema.safeParse({
          customer_id: customerId,
          product_id: productId,
          glass_spec: glassSpec,
          width_mm: widthMm,
          height_mm: heightMm,
          quantity,
          delivery_date: deliveryDate,
          drawing_ref: drawingRef || undefined,
          instructions: instructions || undefined,
        });
        if (!parsed.success) {
          setFieldError(parsed.error.issues[0]?.message ?? 'Invalid input');
          return;
        }
        if (isOnline) {
          await mesApi.records.create(parsed.data);
        } else {
          await queueManager.enqueueOperation({
            operationType: 'CREATE_ORDER',
            entityType: 'production_order',
            payload: parsed.data as unknown as Record<string, unknown>,
          });
          await refreshSyncStats();
          Alert.alert('Queued Offline', 'Order queued in SQLite for automatic sync.');
        }
      }

      if (activeDraftId) {
        await draftManager.discardDraft(activeDraftId);
      }
      await queryClient.invalidateQueries({ queryKey: ['records'] });
      await queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.back();
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : 'Unable to save order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppCard elevated>
          <Text style={styles.title}>
            {existingOrder ? `Edit ${existingOrder.order_no}` : 'New Production Order'}
          </Text>
          <Text style={styles.subtitle}>Fields marked with * are required.</Text>

          {fieldError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{fieldError}</Text>
            </View>
          ) : null}

          {!existingOrder ? (
            <>
              <Text style={styles.groupLabel}>Customer *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {(customersQuery.data ?? []).map((c) => (
                  <Pressable
                    key={c.id}
                    style={[styles.chip, customerId === c.id && styles.chipActive]}
                    onPress={() => setCustomerId(c.id)}
                  >
                    <Text style={[styles.chipText, customerId === c.id && styles.chipTextActive]}>
                      {c.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.groupLabel}>Product *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {(productsQuery.data ?? []).map((p) => (
                  <Pressable
                    key={p.id}
                    style={[styles.chip, productId === p.id && styles.chipActive]}
                    onPress={() => setProductId(p.id)}
                  >
                    <Text style={[styles.chipText, productId === p.id && styles.chipTextActive]}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}

          <AppInput
            label="Glass Specification"
            required
            value={glassSpec}
            onChangeText={setGlassSpec}
            placeholder="e.g. 6mm Clear Tempered"
          />

          <AppInput
            label="Width (mm)"
            required
            keyboardType="numeric"
            value={widthMm}
            onChangeText={setWidthMm}
          />

          <AppInput
            label="Height (mm)"
            required
            keyboardType="numeric"
            value={heightMm}
            onChangeText={setHeightMm}
          />

          <AppInput
            label="Quantity (units)"
            required
            keyboardType="number-pad"
            value={quantity}
            onChangeText={setQuantity}
          />

          <AppInput
            label="Delivery Date (YYYY-MM-DD)"
            required
            value={deliveryDate}
            onChangeText={setDeliveryDate}
            placeholder="2026-12-31"
          />

          <AppInput
            label="Drawing Reference"
            value={drawingRef}
            onChangeText={setDrawingRef}
            placeholder="Optional CAD / Drawing #"
          />

          <AppInput
            label="Production Instructions"
            multiline
            value={instructions}
            onChangeText={setInstructions}
            placeholder="Optional edge work, tempering, or packing notes"
          />
        </AppCard>

        <View style={styles.actions}>
          <AppButton
            title="Cancel"
            variant="outline"
            onPress={() => router.back()}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Save Draft"
            variant="secondary"
            onPress={() => void saveLocalDraft()}
            style={{ flex: 1 }}
          />
        </View>
        <AppButton
          title={isOnline ? 'Save Production Order' : 'Queue Order Offline'}
          variant="primary"
          size="lg"
          loading={submitting}
          onPress={() => void handleSubmit()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  title: { ...Typography.headingLg, color: Colors.textPrimary },
  subtitle: { ...Typography.bodySm, color: Colors.textMuted, marginBottom: Spacing.xs },
  errorBox: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.dangerBorder,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  errorText: { ...Typography.bodySm, color: Colors.dangerText, fontWeight: '600' },
  groupLabel: { ...Typography.label, color: Colors.textPrimary, marginTop: Spacing.xs },
  chipRow: { gap: Spacing.sm, paddingVertical: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.full,
    backgroundColor: Colors.neutralBg,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
  },
  chipActive: { backgroundColor: Colors.brandPrimary, borderColor: Colors.brandPrimary },
  chipText: { ...Typography.label, color: Colors.textSecondary },
  chipTextActive: { color: Colors.textInverse },
  actions: { flexDirection: 'row', gap: Spacing.sm },
});
