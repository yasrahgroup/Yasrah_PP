import { useQuery } from '@tanstack/react-query';
import { Activity, Factory, PackageX, Bell } from 'lucide-react';
import { reportsApi, rawMaterialsApi, notificationsApi } from '../../../shared/api/endpoints';

const REFRESH_INTERVAL_MS = 15_000;

interface StatWidget {
  label: string;
  value: number | undefined;
  icon: typeof Activity;
  colorClass: string;
  isLoading: boolean;
  isError: boolean;
}

export default function LiveStatsPanel() {
  const production = useQuery({
    queryKey: ['live-stats-production'],
    queryFn: () => reportsApi.getProductionSummary(),
    refetchInterval: REFRESH_INTERVAL_MS,
    retry: false,
  });

  const inventory = useQuery({
    queryKey: ['live-stats-inventory'],
    queryFn: () => rawMaterialsApi.getAvailability(),
    refetchInterval: REFRESH_INTERVAL_MS,
    retry: false,
  });

  const notifications = useQuery({
    queryKey: ['live-stats-notifications'],
    queryFn: () => notificationsApi.list({ page_size: 1 }),
    refetchInterval: REFRESH_INTERVAL_MS,
    retry: false,
  });

  const lowStockCount = inventory.data?.filter((item) => item.low_stock || item.reorder_needed).length;
  const anyConnected =
    (!production.isError && production.data !== undefined) ||
    (!inventory.isError && inventory.data !== undefined) ||
    (!notifications.isError && notifications.data !== undefined);

  const widgets: StatWidget[] = [
    {
      label: 'In Production',
      value: production.data?.in_production,
      icon: Factory,
      colorClass: 'text-blue-400',
      isLoading: production.isLoading,
      isError: production.isError,
    },
    {
      label: 'Low Stock Items',
      value: lowStockCount,
      icon: PackageX,
      colorClass: 'text-amber-400',
      isLoading: inventory.isLoading,
      isError: inventory.isError,
    },
    {
      label: 'Unread Alerts',
      value: notifications.data?.unread_count,
      icon: Bell,
      colorClass: 'text-emerald-400',
      isLoading: notifications.isLoading,
      isError: notifications.isError,
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-2 bg-slate-900 border-b border-slate-800">
      <div className="flex items-center gap-1.5 text-xs text-slate-300 mr-1">
        <Activity className={`w-3.5 h-3.5 ${anyConnected ? 'text-emerald-400' : 'text-slate-500'}`} />
        <span>{anyConnected ? 'ERP Telemetry Connected' : 'ERP Telemetry Offline'}</span>
      </div>
      {widgets.map((widget) => (
        <div
          key={widget.label}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700"
        >
          <widget.icon className={`w-4 h-4 ${widget.colorClass}`} />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">
              {widget.isLoading || widget.isError || widget.value === undefined ? '—' : widget.value}
            </p>
            <p className="text-[10px] text-slate-400">{widget.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
