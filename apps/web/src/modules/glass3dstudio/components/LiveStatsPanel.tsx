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
}

export default function LiveStatsPanel() {
  const production = useQuery({
    queryKey: ['live-stats-production'],
    queryFn: () => reportsApi.getProductionSummary(),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const inventory = useQuery({
    queryKey: ['live-stats-inventory'],
    queryFn: () => rawMaterialsApi.getAvailability(),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const notifications = useQuery({
    queryKey: ['live-stats-notifications'],
    queryFn: () => notificationsApi.list({ page_size: 1 }),
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const lowStockCount = inventory.data?.filter((item) => item.low_stock || item.reorder_needed).length;

  const widgets: StatWidget[] = [
    {
      label: 'In Production',
      value: production.data?.in_production,
      icon: Factory,
      colorClass: 'text-blue-400',
      isLoading: production.isLoading,
    },
    {
      label: 'Low Stock Items',
      value: lowStockCount,
      icon: PackageX,
      colorClass: 'text-amber-400',
      isLoading: inventory.isLoading,
    },
    {
      label: 'Unread Alerts',
      value: notifications.data?.unread_count,
      icon: Bell,
      colorClass: 'text-emerald-400',
      isLoading: notifications.isLoading,
    },
  ];

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-gray-900/90 border-b border-gray-800">
      <div className="flex items-center gap-1.5 text-xs text-gray-400 mr-1">
        <Activity className="w-3.5 h-3.5 text-green-400 animate-pulse" />
        <span>Live</span>
      </div>
      {widgets.map((widget) => (
        <div
          key={widget.label}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800/80 border border-gray-700"
        >
          <widget.icon className={`w-4 h-4 ${widget.colorClass}`} />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">
              {widget.isLoading ? '—' : (widget.value ?? 0)}
            </p>
            <p className="text-[10px] text-gray-400">{widget.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
