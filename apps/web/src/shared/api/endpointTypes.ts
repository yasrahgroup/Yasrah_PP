export type ApiPayload = Record<string, unknown>;

export interface AuditLogRecord {
  id: string;
  event_type?: string;
  username?: string;
  outcome?: string;
  created_at: string;
  [key: string]: unknown;
}

export interface CrmCustomerRecord {
  id: string;
  code?: string;
  name: string;
  email?: string;
  phone?: string;
  classification?: string;
  creditLimit?: number;
  paymentTerms?: string;
  trnNumber?: string;
  paymentTermsDays?: number;
  status?: string;
  [key: string]: unknown;
}

export interface CrmContactRecord {
  id: string;
  fullName?: string;
  designation?: string;
  email?: string;
  phone?: string;
  primary?: boolean;
  [key: string]: unknown;
}

export interface CrmEnquiryRecord {
  id: string;
  enquiryNo?: string;
  subject?: string;
  description?: string;
  priority?: string;
  status?: string;
  customerId?: string;
  [key: string]: unknown;
}

export interface CrmCommunicationRecord {
  id: string;
  channel?: string;
  direction?: string;
  subject?: string;
  summary?: string;
  loggedAt: string;
  [key: string]: unknown;
}

export interface CrmCustomerHistoryRecord {
  customer?: CrmCustomerRecord;
  contacts?: CrmContactRecord[];
  enquiries?: CrmEnquiryRecord[];
  communications?: CrmCommunicationRecord[];
  [key: string]: unknown;
}

export interface CrmLeadRecord {
  id: string;
  leadNo?: string;
  lead_no?: string;
  companyName?: string;
  company_name?: string;
  contactName?: string;
  contact_name?: string;
  classification?: string;
  estimatedValue?: number;
  estimated_value?: number;
  status: string;
  convertedCustomerId?: string;
  converted_customer_id?: string;
  [key: string]: unknown;
}

export interface CrmFollowUpRecord {
  id: string;
  followUpType?: string;
  scheduledAt: string;
  notes?: string;
  status?: string;
  [key: string]: unknown;
}

export interface SalesPipelineRecord {
  totalEnquiries?: number;
  totalQuotations?: number;
  totalSalesOrders?: number;
  totalPipelineValue?: number;
  enquiriesCount?: number;
  quotationsCount?: number;
  ordersCount?: number;
  enquiryCount?: number;
  salesOrderCount?: number;
  pipelineValue?: number;
  wonValue?: number;
  [key: string]: unknown;
}

export interface SalesEnquiryRecord {
  id: string;
  enquiryNo?: string;
  productRequirements?: string;
  status: string;
  customerId?: string;
  [key: string]: unknown;
}

export interface SalesQuotationRecord {
  id: string;
  quotationNo?: string;
  quotation_no?: string;
  customer_name?: string;
  revisionNo?: number;
  revision_no?: number;
  totalAmount?: number;
  total_amount?: number;
  currencyCode?: string;
  currency_code?: string;
  status: string;
  createdBy?: string;
  created_by?: string;
  customerId?: string;
  discountAmount?: number;
  taxPercent?: number;
  [key: string]: unknown;
}

export interface SalesOrderRecord {
  id: string;
  salesOrderNo?: string;
  customerPoNumber?: string;
  subtotal?: number;
  taxAmount?: number;
  taxPercent?: number;
  totalAmount?: number;
  currencyCode?: string;
  amendmentCount?: number;
  status: string;
  productionOrderId?: string;
  productionOrder?: { orderNo?: string; order_no?: string };
  [key: string]: unknown;
}

export interface SiteSurveyOpeningRecord {
  id: string;
  openingCode: string;
  floorLocation?: string;
  width: number;
  height: number;
  unit: string;
  quantity: number;
  glassType: string;
  areaM2: number;
  areaSqft: number;
  glassSpec?: string;
  thicknessMm: number;
  drawingUrl?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface SiteSurveyAttachmentRecord {
  id: string;
  title: string;
  fileType: string;
  uploadedBy?: string;
  createdAt: string;
  fileUrl: string;
  [key: string]: unknown;
}

export interface SiteSurveyRecord {
  id: string;
  surveyNo: string;
  siteName: string;
  siteAddress?: string;
  customerName?: string;
  surveyorName?: string;
  surveyDate?: string;
  status: string;
  notes?: string;
  revisionNo?: number;
  totalOpenings?: number;
  totalAreaM2?: number;
  totalAreaSqft?: number;
  assignedTo?: string;
  scheduledDate?: string;
  siteContactName?: string;
  siteContactPhone?: string;
  createdAt?: string;
  updatedAt?: string;
  currentRevision: number;
  submittedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  survey?: SiteSurveyRecord;
  openings?: SiteSurveyOpeningRecord[];
  attachments?: SiteSurveyAttachmentRecord[];
  [key: string]: unknown;
}

export interface SiteSurveyDetailRecord {
  survey: SiteSurveyRecord;
  openings: SiteSurveyOpeningRecord[];
  attachments: SiteSurveyAttachmentRecord[];
  [key: string]: unknown;
}

export interface TaxConfigRecord {
  id?: string;
  taxCode: string;
  taxName?: string;
  countryCode?: string;
  ratePercent?: number;
  [key: string]: unknown;
}

export interface EstimationLineItemRecord {
  id?: string;
  lineNo?: number;
  description?: string;
  widthMm?: number;
  heightMm?: number;
  quantity?: number;
  areaM2?: number;
  processingCost?: number;
  lineTotal?: number;
  [key: string]: unknown;
}

export interface EstimationRecord {
  id: string;
  estimationNo?: string;
  totalAreaM2?: number;
  totalAreaSqft?: number;
  yieldPercent?: number;
  finalAmount?: number;
  currencyCode?: string;
  status?: string;
  materialCost?: number;
  temperingCost?: number;
  processingCost?: number;
  wastageCost?: number;
  transportCost?: number;
  subtotal?: number;
  marginAmount?: number;
  marginPercent?: number;
  wastagePercent?: number;
  sheetWidthMm?: number;
  sheetHeightMm?: number;
  taxCode?: string;
  taxPercent?: number;
  taxAmount?: number;
  estimatedSheetsRequired?: number;
  estimation?: EstimationRecord;
  items: EstimationLineItemRecord[];
  [key: string]: unknown;
}

export interface PlanningMachineRecord {
  id: string;
  machineCode?: string;
  name?: string;
  stage?: string;
  capacityPerHour?: number;
  status?: string;
  [key: string]: unknown;
}

export interface PlanningScheduleRecord {
  id: string;
  scheduledStart: string;
  scheduledEnd: string;
  priority?: string;
  status?: string;
  [key: string]: unknown;
}

export interface PlanningTerminalRecord {
  id: string;
  terminalCode?: string;
  name?: string;
  deviceIdentifier?: string;
  status?: string;
  [key: string]: unknown;
}

export interface DispatchNoteRecord {
  id: string;
  dispatchNo?: string;
  vehicleNo?: string;
  driverName?: string;
  deliveryAddress?: string;
  totalQty?: number;
  totalAreaM2?: number;
  status: string;
  [key: string]: unknown;
}

export interface ProjectDetailsRecord {
  id?: string;
  projectId?: string;
  projectCode?: string;
  code?: string;
  name?: string;
  siteAddress?: string;
  status?: string;
  completionPct?: number;
  completedTaskCount?: number;
  taskCount?: number;
  openSnagCount?: number;
  [key: string]: unknown;
}

export interface InstallationTeamRecord {
  id: string;
  name?: string;
  teamCode?: string;
  supervisorName?: string;
  supervisorPhone?: string;
  memberCount?: number;
  [key: string]: unknown;
}

export interface InstallationTaskRecord {
  id: string;
  title?: string;
  zoneOrFloor?: string;
  progressPct?: number;
  plannedDate?: string;
  status: string;
  [key: string]: unknown;
}

export interface InstallationSnagPhotoRecord {
  id: string;
  photoType: string;
  photoUrl?: string;
  caption?: string;
  [key: string]: unknown;
}

export interface InstallationSnagRecord {
  id: string;
  snagNo?: string;
  title?: string;
  location?: string;
  severity?: string;
  assignedTo?: string;
  dueDate?: string;
  reopenedCount: number;
  status: string;
  customerSignoffAt?: string;
  resolutionNotes?: string;
  customerSignoffBy?: string;
  photos?: InstallationSnagPhotoRecord[];
  [key: string]: unknown;
}

export interface TeamMemberRecord {
  id: string;
  fullName?: string;
  role?: string;
  phone?: string;
  active?: boolean;
  [key: string]: unknown;
}

export interface HandoverChecklistRecord {
  id: string;
  title?: string;
  checklistNo?: string;
  handoverDate?: string;
  status: string;
  customerSignoffName?: string;
  pmSignoffName?: string;
  [key: string]: unknown;
}

export interface HandoverItemRecord {
  id: string;
  status: string;
  itemName?: string;
  required?: boolean;
  category?: string;
  completedBy?: string;
  [key: string]: unknown;
}

export interface HandoverDetailRecord {
  checklist: HandoverChecklistRecord;
  items: HandoverItemRecord[];
  completedItems: number;
  totalItems: number;
  [key: string]: unknown;
}

export interface MaterialConsumptionRecord {
  id: string;
  materialName?: string;
  quantity?: number;
  unit?: string;
  consumptionDate?: string;
  recordedBy?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface MaterialConsumptionSummaryRecord {
  materialName: string;
  totalQuantity?: number;
  unit?: string;
  entryCount?: number;
  [key: string]: unknown;
}

export interface FinanceSummaryRecord {
  currency?: string;
  country_code?: string;
  vat_rate?: number;
  tax_code?: string;
  totalInvoiced?: number;
  totalCollected?: number;
  totalOutstanding?: number;
  totalExpenses?: number;
  totalReceivables?: number;
  totalPayables?: number;
  netCashPosition?: number;
  overdueInvoicesCount?: number;
  [key: string]: unknown;
}

export interface FinanceSettingsRecord {
  taxCode?: string;
  countryCode?: string;
  vatRate?: number;
  currency?: string;
  trnNumber?: string;
  [key: string]: unknown;
}

export interface FinanceInvoiceRecord {
  id: string;
  invoiceNo?: string;
  customerName?: string;
  currency?: string;
  subtotal?: number;
  vatAmount?: number;
  totalAmount?: number;
  balanceDue: number;
  status: string;
  [key: string]: unknown;
}

export interface ApInvoiceRecord {
  id: string;
  invoiceNumber?: string;
  supplierName?: string;
  currency?: string;
  totalAmount?: number;
  paidAmount?: number;
  balanceDue?: number;
  matchStatus?: string;
  status: string;
  [key: string]: unknown;
}

export interface FinanceExpenseRecord {
  id: string;
  expenseNo?: string;
  vendorName?: string;
  currency?: string;
  amountExclVat?: number;
  vatAmount?: number;
  totalAmount?: number;
  [key: string]: unknown;
}

export interface CoaAccountRecord {
  id: string;
  accountCode?: string;
  name?: string;
  accountType: string;
  subType?: string;
  [key: string]: unknown;
}

export interface JournalEntryRecord {
  id: string;
  entryNo?: string;
  entryDate?: string;
  referenceType?: string;
  description?: string;
  totalDebit?: number;
  totalCredit?: number;
  status: string;
  [key: string]: unknown;
}

export interface BankAccountRecord {
  id: string;
  accountName?: string;
  bankName?: string;
  accountNumber?: string;
  currency?: string;
  currentBalance?: number;
  [key: string]: unknown;
}

export interface CreditDebitNoteRecord {
  id: string;
  noteNo?: string;
  noteType?: string;
  partyName?: string;
  currency?: string;
  totalAmount?: number;
  status: string;
  [key: string]: unknown;
}

export interface TrialBalanceRowRecord {
  accountId: string;
  accountCode?: string;
  accountName?: string;
  debit?: number;
  credit?: number;
  [key: string]: unknown;
}

export interface TrialBalanceReportRecord {
  totalDebit?: number;
  totalCredit?: number;
  rows?: TrialBalanceRowRecord[];
  [key: string]: unknown;
}

export interface ProfitAndLossReportRecord {
  totalRevenue?: number;
  totalExpense?: number;
  netProfit?: number;
  [key: string]: unknown;
}

export interface BalanceSheetReportRecord {
  totalAssets?: number;
  totalLiabilities?: number;
  totalEquity?: number;
  [key: string]: unknown;
}

export interface CashFlowReportRecord {
  operatingInflows?: number;
  operatingOutflows?: number;
  netOperatingCashFlow?: number;
  [key: string]: unknown;
}

export interface VatReturnRecord {
  id: string;
  returnNo?: string;
  periodFrom?: string;
  periodTo?: string;
  countryCode?: string;
  taxCode?: string;
  trnNumber?: string;
  standardRatedSupplies?: number;
  zeroRatedOrExemptSupplies?: number;
  outputVat?: number;
  recoverableInputVat?: number;
  netVatPayable?: number;
  status: string;
  [key: string]: unknown;
}

export interface StockAdjustmentRequestRecord {
  id: string;
  requestNo: string;
  materialId: string;
  materialCode?: string;
  materialName?: string;
  adjustmentType?: string;
  currentQty: number;
  targetQty: number;
  deltaQty: number;
  quantity?: number;
  location?: string;
  reason?: string;
  status: string;
  requestedBy: string;
  approvedBy?: string | null;
  createdAt?: string;
  [key: string]: unknown;
}

export interface InventoryReconciliationLineRecord {
  materialId: string;
  materialCode: string;
  materialName: string;
  stockOnHand: number;
  ledgerNetQty: number;
  varianceQty: number;
  reconciled: boolean;
}

export interface InventoryReconciliationReportRecord {
  reconciledAt: string;
  totalSkus: number;
  matchedSkus: number;
  varianceSkus: number;
  totalAbsoluteVariance: number;
  lines: InventoryReconciliationLineRecord[];
  [key: string]: unknown;
}

export interface PlanningCapacityRecord {
  totalMachines?: number;
  activeMachines?: number;
  totalHourlyCapacity?: number;
  scheduledJobs?: number;
  [key: string]: unknown;
}

export interface GlassRemnantRecord {
  id: string;
  remnantCode: string;
  qrPayload: string;
  glassType: string;
  thicknessMm: number;
  widthMm: number;
  heightMm: number;
  areaM2: number;
  status: 'IDENTIFIED' | 'REGISTERED' | 'RESERVED' | 'REUSED' | 'SCRAPPED';
  rackCode?: string | null;
  location: string;
  batchNo?: string | null;
  reservedBy?: string | null;
  reservedForOrderId?: string | null;
  reservedForJobId?: string | null;
  reusedAreaM2?: number | null;
  scrappedReason?: string | null;
  unitCostPerM2: number;
  estimatedValue: number;
  notes?: string | null;
  createdBy: string;
  createdAt: string;
  sourceCuttingRunId?: string;
  [key: string]: unknown;
}

export interface RemnantMatchRecord {
  remnant: GlassRemnantRecord;
  rotated: boolean;
  wasteAreaM2: number;
  fitUtilizationPct: number;
  [key: string]: unknown;
}

export interface InventoryRackRecord {
  id: string;
  rackCode: string;
  rackName?: string;
  location?: string;
  [key: string]: unknown;
}

export interface RemnantYieldReportRecord {
  totalRemnants?: number;
  availableRemnants?: number;
  reusedRemnants?: number;
  scrappedRemnants?: number;
  registeredCount?: number;
  reservedCount?: number;
  reusedCount?: number;
  totalAreaM2?: number;
  availableAreaM2?: number;
  reservedAreaM2?: number;
  reusedAreaM2?: number;
  reuseYieldPct?: number;
  totalCapturedAreaM2?: number;
  reuseRatePercent?: number;
  byGlassSpec?: Array<{
    glassType: string;
    thicknessMm: number;
    totalCount: number;
    availableCount: number;
    reservedCount: number;
    reusedCount: number;
    scrappedCount: number;
    totalAreaM2: number;
    reusedAreaM2: number;
    reuseRatePct: number;
    recoveredValue: number;
  }>;
  [key: string]: unknown;
}

export interface ExecutiveAnalyticsRecord {
  revenue?: number;
  ordersCount?: number;
  activeCustomers?: number;
  productionCompletionRate?: number;
  finance?: { total_invoiced?: number; net_vat_payable?: number };
  projects?: { active_projects?: number; open_snags?: number; completed_tasks?: number; total_tasks?: number };
  sales?: { quotation_count?: number; sales_order_count?: number; sales_order_value?: number };
  dispatch?: { total_dispatches?: number; in_transit?: number; delivered?: number };
  inventory?: { low_stock_count?: number };
  [key: string]: unknown;
}
