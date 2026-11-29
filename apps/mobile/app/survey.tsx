import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { cacheRepository } from '../src/database/repositories/cache-repository';
import { queueManager } from '../src/offline-sync/queue/queue-manager';
import { mesApi } from '../src/api/client';
import { useAppStore } from '../src/shared/useAppStore';
import { StatusPill } from '../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput, EmptyState } from '../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../src/shared/tokens';

export interface SiteSurveyItem {
  id: string;
  surveyNo: string;
  siteName: string;
  siteAddress?: string;
  status: string;
  openingsCount?: number;
}

const GLASS_TYPES = [
  '12mm Tempered Clear',
  '10mm Tempered Clear',
  'Double Glazed (6+12+6mm)',
  'Laminated (6+1.52+6mm)',
  '8mm Frosted Tempered',
  'Fire Rated 60min',
];

export default function SiteSurveyScreen() {
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [selectedSurvey, setSelectedSurvey] = useState<SiteSurveyItem | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  // Opening form fields
  const [openingCode, setOpeningCode] = useState('');
  const [floorLocation, setFloorLocation] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [glassType, setGlassType] = useState('12mm Tempered Clear');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const surveysQuery = useQuery<SiteSurveyItem[]>({
    queryKey: ['mobile-site-surveys'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.siteSurveys.list();
          const mapped: SiteSurveyItem[] = (res.data || []).map((s: any) => ({
            id: s.id,
            surveyNo: s.surveyNo || s.survey_no || 'SURV-01',
            siteName: s.siteName || s.site_name || 'Construction Site',
            siteAddress: s.siteAddress || s.site_address,
            status: s.status || 'SCHEDULED',
            openingsCount: s.openings?.length ?? 0,
          }));
          await cacheRepository.bulkUpsert(
            mapped.map((m) => ({
              entityType: 'site_survey',
              entityId: m.id,
              record: m as unknown as Record<string, unknown>,
              version: 1,
            }))
          );
          return mapped;
        } catch {
          // fallback to offline cache
        }
      }
      return cacheRepository.listByType<SiteSurveyItem>('site_survey');
    },
  });

  const handleOpenAddModal = (survey: SiteSurveyItem) => {
    setSelectedSurvey(survey);
    setOpeningCode(`W-${Date.now().toString().slice(-3)}`);
    setFloorLocation('Ground Floor');
    setWidth('1200');
    setHeight('2100');
    setQuantity('1');
    setNotes('');
    setModalVisible(true);
  };

  const handleSaveOpening = async () => {
    if (!selectedSurvey) return;
    const w = Number(width);
    const h = Number(height);
    const q = Number(quantity);

    if (!openingCode.trim()) {
      Alert.alert('Validation Error', 'Opening code is required (e.g. W-01).');
      return;
    }
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
      Alert.alert('Validation Error', 'Width and height must be positive numbers in mm.');
      return;
    }

    const payload = {
      openingCode: openingCode.trim(),
      floorLocation: floorLocation.trim(),
      width: w,
      height: h,
      unit: 'MM',
      thicknessMm: 12,
      glassType,
      glassSpec: glassType,
      quantity: q > 0 ? q : 1,
      notes: notes.trim() || undefined,
    };

    setSubmitting(true);
    try {
      if (isOnline) {
        await mesApi.siteSurveys.addOpening(selectedSurvey.id, payload);
        Alert.alert('Success', 'Opening measurement recorded on server.');
      } else {
        await queueManager.enqueueOperation({
          operationType: 'SITE_SURVEY_OPENING',
          entityType: 'site_survey_opening',
          entityId: selectedSurvey.id,
          payload,
        });
        await refreshSyncStats();
        Alert.alert('Saved Offline', 'Measurement queued for synchronization when connectivity is restored.');
      }

      setModalVisible(false);
      await queryClient.invalidateQueries({ queryKey: ['mobile-site-surveys'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to record site opening');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Field Site Survey</Text>
        <Text style={styles.subtitle}>
          Record window and door glass openings directly on construction sites.
        </Text>
      </View>

      <FlatList
        data={surveysQuery.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={surveysQuery.isFetching}
            onRefresh={() => surveysQuery.refetch()}
            tintColor={Colors.brandPrimary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="clipboard-outline"
            title="No Active Site Surveys"
            description="No site surveys are scheduled for your account."
          />
        }
        renderItem={({ item }) => (
          <AppCard style={styles.card}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.surveyNo}>{item.surveyNo}</Text>
                <Text style={styles.siteName}>{item.siteName}</Text>
                {item.siteAddress && <Text style={styles.address}>{item.siteAddress}</Text>}
              </View>
              <StatusPill label={item.status} />
            </View>

            <View style={styles.cardFooter}>
              <AppButton
                title="Add Opening"
                size="sm"
                variant="primary"
                icon={<Ionicons name="add-circle-outline" size={16} color={Colors.textInverse} />}
                onPress={() => handleOpenAddModal(item)}
              />
            </View>
          </AppCard>
        )}
      />

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Capture Opening Schedule</Text>
                <Text style={styles.modalSubtitle}>{selectedSurvey?.siteName} ({selectedSurvey?.surveyNo})</Text>
              </View>

              <View style={styles.form}>
                <AppInput
                  label="Opening Reference / Code"
                  placeholder="e.g. W-101, D-02"
                  value={openingCode}
                  onChangeText={setOpeningCode}
                />
                <AppInput
                  label="Floor / Elevation Tag"
                  placeholder="e.g. Level 2 - East Facade"
                  value={floorLocation}
                  onChangeText={setFloorLocation}
                />
                <View style={styles.rowInputs}>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label="Width (mm)"
                      keyboardType="numeric"
                      value={width}
                      onChangeText={setWidth}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label="Height (mm)"
                      keyboardType="numeric"
                      value={height}
                      onChangeText={setHeight}
                    />
                  </View>
                </View>

                <AppInput
                  label="Quantity"
                  keyboardType="numeric"
                  value={quantity}
                  onChangeText={setQuantity}
                />

                <Text style={styles.inputLabel}>Glass Specification</Text>
                <View style={styles.glassTypeChips}>
                  {GLASS_TYPES.map((type) => (
                    <Text
                      key={type}
                      style={[
                        styles.chip,
                        glassType === type && styles.chipActive,
                      ]}
                      onPress={() => setGlassType(type)}
                    >
                      {type}
                    </Text>
                  ))}
                </View>

                <AppInput
                  label="Field Notes / Remarks"
                  placeholder="e.g. Chamfer required on bottom edge"
                  value={notes}
                  onChangeText={setNotes}
                />
              </View>

              <View style={styles.modalActions}>
                <AppButton
                  title="Cancel"
                  variant="outline"
                  onPress={() => setModalVisible(false)}
                />
                <AppButton
                  title={submitting ? 'Saving...' : isOnline ? 'Submit Opening' : 'Queue Offline'}
                  variant="primary"
                  loading={submitting}
                  onPress={handleSaveOpening}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  header: { padding: Spacing.lg, gap: Spacing.xs, borderBottomWidth: 1, borderBottomColor: Colors.borderSubtle },
  title: { ...Typography.headingLg, color: Colors.textPrimary },
  subtitle: { ...Typography.bodySm, color: Colors.textSecondary },
  listContent: { padding: Spacing.lg, gap: Spacing.md },
  card: { padding: Spacing.md, gap: Spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  surveyNo: { ...Typography.caption, color: Colors.brandPrimary, fontWeight: '700' },
  siteName: { ...Typography.headingSm, color: Colors.textPrimary, marginTop: 4 },
  address: { ...Typography.bodySm, color: Colors.textMuted, marginTop: 4 },
  cardFooter: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: Spacing.xs },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: Colors.bgSurface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    maxHeight: '90%',
    padding: Spacing.lg,
  },
  modalHeader: { gap: 4, marginBottom: Spacing.md },
  modalTitle: { ...Typography.headingMd, color: Colors.textPrimary },
  modalSubtitle: { ...Typography.bodySm, color: Colors.textSecondary },
  form: { gap: Spacing.md },
  rowInputs: { flexDirection: 'row', gap: Spacing.md },
  inputLabel: { ...Typography.caption, color: Colors.textSecondary, fontWeight: '600', marginBottom: 4 },
  glassTypeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    backgroundColor: Colors.bgPrimary,
    color: Colors.textSecondary,
    fontSize: 12,
  },
  chipActive: {
    borderColor: Colors.brandPrimary,
    backgroundColor: '#eff6ff',
    color: Colors.brandPrimary,
    fontWeight: '700',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.sm, marginTop: Spacing.lg },
});
