import { z } from 'zod';

export const uuidSchema = z.string().uuid('Must be a valid UUID');

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
  device_id: z.string().optional(),
});

export const productionOrderCreateSchema = z.object({
  customer_id: uuidSchema,
  project_id: uuidSchema.nullish(),
  product_id: uuidSchema,
  glass_spec: z.string().trim().min(1, 'Glass specification is required'),
  width_mm: z.coerce.number().gt(0, 'Width (mm) must be greater than zero'),
  height_mm: z.coerce.number().gt(0, 'Height (mm) must be greater than zero'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
  delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Delivery date must be YYYY-MM-DD'),
  drawing_ref: z.string().trim().optional(),
  instructions: z.string().trim().optional(),
  lites_per_unit: z.coerce.number().int().min(1).optional(),
});

export const productionOrderUpdateSchema = z.object({
  glass_spec: z.string().trim().min(1).optional(),
  width_mm: z.coerce.number().gt(0).optional(),
  height_mm: z.coerce.number().gt(0).optional(),
  quantity: z.coerce.number().int().min(1).optional(),
  delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  drawing_ref: z.string().trim().optional(),
  instructions: z.string().trim().optional(),
  status: z.enum(['DRAFT', 'RELEASED', 'IN_PRODUCTION', 'COMPLETED']).optional(),
  expected_version: z.number().int().nonnegative().optional(),
});

export const scanRequestSchema = z
  .object({
    qr_token: uuidSchema,
    station_code: z.string().trim().min(1, 'Station code is required'),
    action: z.enum(['START', 'CLOSE']),
    completed_qty: z.coerce.number().int().nonnegative().optional(),
    rejected_qty: z.coerce.number().int().nonnegative().optional(),
    breakage_qty: z.coerce.number().int().nonnegative().optional(),
    batch_no: z.string().trim().optional(),
    comments: z.string().trim().optional(),
  })
  .refine(
    (data) => data.action !== 'CLOSE' || (data.completed_qty !== undefined && data.completed_qty >= 0),
    {
      message: 'completed_qty is required when closing a routing step',
      path: ['completed_qty'],
    }
  );

export const holdItemCreateSchema = z.object({
  reference_no: z.string().trim().min(1, 'Reference no is required'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
  reason: z.string().trim().min(1, 'Hold reason is required'),
});

export const qcInspectionCreateSchema = z
  .object({
    job_card_id: uuidSchema,
    checked_qty: z.coerce.number().int().min(1, 'Checked quantity must be at least 1'),
    approved_qty: z.coerce.number().int().min(0, 'Approved quantity cannot be negative'),
    hold_qty: z.coerce.number().int().min(0, 'Hold quantity cannot be negative'),
    comments: z.string().trim().optional(),
    holds: z.array(holdItemCreateSchema).optional(),
  })
  .refine((data) => data.approved_qty + data.hold_qty <= data.checked_qty, {
    message: 'approved_qty + hold_qty cannot exceed checked_qty',
    path: ['approved_qty'],
  });

export const reworkResolutionSchema = z.object({
  corrective_action: z.string().trim().min(1, 'Corrective action is required'),
  decision: z.enum(['RELEASED', 'REJECTED']),
  comments: z.string().trim().optional(),
  expected_version: z.number().int().nonnegative().optional(),
});

export const packingBatchCreateSchema = z.object({
  job_card_id: uuidSchema,
  station_code: z.string().trim().min(1, 'Station code is required'),
  rack_no: z.string().trim().min(1, 'Rack number is required'),
  packed_qty: z.coerce.number().int().min(1, 'Packed quantity must be at least 1'),
  comments: z.string().trim().optional(),
});

export const deviceRegisterSchema = z.object({
  device_id: z.string().trim().min(1),
  platform: z.enum(['ios', 'android', 'web']),
  push_token: z.string().trim().optional(),
});

export const syncResolveSchema = z.object({
  operation_id: z.string().trim().min(1),
  resolution: z.enum(['KEEP_SERVER', 'FORCE_CLIENT', 'RETRY']),
  merged_payload: z.record(z.unknown()).optional(),
});

export const rawMaterialMovementCreateSchema = z.object({
  material_id: uuidSchema,
  stock_entry_id: uuidSchema.optional(),
  movement_type: z.enum(['RECEIPT', 'ISSUE', 'ADJUSTMENT', 'RETURN', 'TRANSFER']),
  quantity: z.coerce.number().gt(0, 'Quantity must be greater than zero'),
  reference_no: z.string().trim().optional(),
  from_location: z.string().trim().optional(),
  to_location: z.string().trim().optional(),
  batch_no: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export const shiftHandoverCreateSchema = z.object({
  shift_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Shift date must be YYYY-MM-DD'),
  shift_name: z.string().trim().min(1, 'Shift name is required'),
  from_shift: z.string().trim().min(1, 'From shift is required'),
  to_shift: z.string().trim().min(1, 'To shift is required'),
  work_center_id: uuidSchema.optional(),
  outgoing_notes: z.string().trim().min(1, 'Outgoing notes are required'),
  incoming_notes: z.string().trim().min(1, 'Incoming notes are required'),
  open_issues: z.string().trim().min(1, 'Open issues summary is required'),
  safety_notes: z.string().trim().min(1, 'Safety notes are required'),
});

export const workCenterDowntimeCreateSchema = z.object({
  reason: z.string().trim().min(1, 'Downtime reason is required'),
  started_at: z.string().trim().min(1, 'Start time is required'),
  notes: z.string().trim().optional(),
});

export const workCenterDowntimeEndSchema = z.object({
  ended_at: z.string().trim().min(1, 'End time is required'),
  resolution_notes: z.string().trim().optional(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type ProductionOrderCreateValues = z.infer<typeof productionOrderCreateSchema>;
export type ProductionOrderUpdateValues = z.infer<typeof productionOrderUpdateSchema>;
export type ScanRequestValues = z.infer<typeof scanRequestSchema>;
export type QcInspectionCreateValues = z.infer<typeof qcInspectionCreateSchema>;
export type ReworkResolutionValues = z.infer<typeof reworkResolutionSchema>;
export type PackingBatchCreateValues = z.infer<typeof packingBatchCreateSchema>;
export type DeviceRegisterValues = z.infer<typeof deviceRegisterSchema>;
export type SyncResolveValues = z.infer<typeof syncResolveSchema>;
export type RawMaterialMovementCreateValues = z.infer<typeof rawMaterialMovementCreateSchema>;
export type ShiftHandoverCreateValues = z.infer<typeof shiftHandoverCreateSchema>;
export type WorkCenterDowntimeCreateValues = z.infer<typeof workCenterDowntimeCreateSchema>;
export type WorkCenterDowntimeEndValues = z.infer<typeof workCenterDowntimeEndSchema>;
