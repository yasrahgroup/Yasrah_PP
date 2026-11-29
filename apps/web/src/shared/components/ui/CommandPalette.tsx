import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Home, FileText, Layers, Scan, ShieldCheck, PackageCheck, CheckCircle2, Package, BarChart3, Settings, Plus, RefreshCw, Printer, QrCode } from 'lucide-react';

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  icon?: React.ReactNode;
  category?: string;
  keywords?: string[];
  action: () => void;
  disabled?: boolean;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
  placeholder?: string;
  title?: string;
}

export function CommandPalette({ isOpen, onClose, items, placeholder = 'Type a command or search...', title = 'Command Palette' }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filteredItems = useMemo(() => {
    if (!query.trim()) {
      // Show recent/frequent items when no query
      return items.filter(item => !item.disabled);
    }

    const lowerQuery = query.toLowerCase();
    return items
      .filter(item => !item.disabled)
      .map(item => {
        const labelMatch = item.label.toLowerCase().includes(lowerQuery);
        const descMatch = item.description?.toLowerCase().includes(lowerQuery);
        const keywordMatch = item.keywords?.some(k => k.toLowerCase().includes(lowerQuery));
        const score = (labelMatch ? 3 : 0) + (descMatch ? 2 : 0) + (keywordMatch ? 1 : 0);
        return { item, score };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ item }) => item);
  }, [query, items]);

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => Math.min(prev + 1, filteredItems.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter' && filteredItems[selectedIndex]) {
        e.preventDefault();
        filteredItems[selectedIndex].action();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, onClose]);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current && filteredItems[selectedIndex]) {
      const selectedElement = listRef.current.children[selectedIndex] as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex, filteredItems]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-toast)] flex items-start justify-center pt-16 px-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[var(--color-bg-modal-backdrop)]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-2xl bg-[var(--color-bg-surface)] rounded-xl shadow-xl border border-[var(--color-border-default)] overflow-hidden animate-in">
        <div className="p-4 border-b border-[var(--color-border-subtle)]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-text-muted)]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full pl-10 pr-10 py-3 text-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)] focus:border-[var(--color-brand-primary)]"
              aria-label="Search commands"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 text-xs text-[var(--color-text-muted)] bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded" aria-hidden="true">
              ⌘K
            </kbd>
          </div>
        </div>

        <div
          ref={listRef}
          className="max-h-96 overflow-y-auto"
          role="listbox"
          aria-label="Commands"
        >
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-[var(--color-text-muted)]">
              <Search className="w-8 h-8 mx-auto mb-2 opacity-50" aria-hidden="true" />
              <p>No commands found for "{query}"</p>
            </div>
          ) : (
            <ul className="py-2" role="listbox">
              {filteredItems.map((item, index) => (
                <li
                  key={item.id}
                  role="option"
                  aria-selected={index === selectedIndex}
                  className={`px-4 py-3 flex items-center gap-3 transition-colors ${
                    index === selectedIndex
                      ? 'bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]'
                      : 'hover:bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]'
                  }`}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  {item.icon && (
                    <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium truncate">{item.label}</span>
                      {item.shortcut && (
                        <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-[var(--color-text-muted)] bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded" aria-hidden="true">
                          {item.shortcut}
                        </kbd>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-sm truncate opacity-75">{item.description}</p>
                    )}
                  </div>
                  {item.category && (
                    <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-[var(--color-neutral-200)] text-[var(--color-neutral-600)]">
                      {item.category}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="p-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] flex items-center justify-between text-xs text-[var(--color-text-muted)]">
          <span>↑↓ Navigate • Enter Select • Esc Close</span>
          <span className="flex items-center gap-2">
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded">⌘</kbd>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded">K</kbd>
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}

// Hook for managing command palette state
export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);

  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);
  const toggle = () => setIsOpen(prev => !prev);

  return { isOpen, open, close, toggle };
}

// Default application commands
export function createAppCommands(navigate: (path: string) => void, additionalCommands: CommandItem[] = []): CommandItem[] {
  const navigationCommands: CommandItem[] = [
    {
      id: 'nav-dashboard',
      label: 'Dashboard',
      description: 'View production overview and KPIs',
      shortcut: '⌘1',
      icon: <Home className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['home', 'overview', 'kpi'],
      action: () => navigate('/dashboard'),
    },
    {
      id: 'nav-orders',
      label: 'Production Orders',
      description: 'Manage production orders and job cards',
      shortcut: '⌘2',
      icon: <FileText className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['orders', 'mo', 'production'],
      action: () => navigate('/orders'),
    },
    {
      id: 'nav-job-cards',
      label: 'Job Cards & QR',
      description: 'View and manage job card travelers',
      shortcut: '⌘3',
      icon: <QrCode className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['job cards', 'qr', 'traveler'],
      action: () => navigate('/job-cards'),
    },
    {
      id: 'nav-workflow',
      label: 'Production Workflow',
      description: 'Step-by-step manufacturing workflow',
      shortcut: '⌘4',
      icon: <Layers className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['workflow', 'steps', 'manufacturing', 'mes'],
      action: () => navigate('/workflow'),
    },
    {
      id: 'nav-scan',
      label: 'Work Center Scan',
      description: 'Scan QR codes at work stations',
      shortcut: '⌘5',
      icon: <Scan className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['scan', 'station', 'qr code', 'start', 'close'],
      action: () => navigate('/scan'),
    },
    {
      id: 'nav-qc',
      label: 'Quality Control',
      description: 'Inspect and approve/rework units',
      icon: <ShieldCheck className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['qc', 'quality', 'inspection', 'approve', 'rework'],
      action: () => navigate('/qc'),
    },
    {
      id: 'nav-packing',
      label: 'Packing & Dispatch',
      description: 'Pack finished units for dispatch',
      icon: <PackageCheck className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['packing', 'dispatch', 'rack', 'shipping'],
      action: () => navigate('/packing'),
    },
    {
      id: 'nav-audit',
      label: 'Audit Trail',
      description: 'View completed job cards and audit logs',
      icon: <CheckCircle2 className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['audit', 'completed', 'trail', 'history'],
      action: () => navigate('/audit'),
    },
    {
      id: 'nav-inventory',
      label: 'Inventory',
      description: 'Manage inventory and stock levels',
      icon: <Package className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['inventory', 'stock', 'warehouse', 'materials'],
      action: () => navigate('/inventory'),
    },
    {
      id: 'nav-reports',
      label: 'Reports & Analytics',
      description: 'View production reports and analytics',
      icon: <BarChart3 className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['reports', 'analytics', 'kpi', 'production summary'],
      action: () => navigate('/reports'),
    },
    {
      id: 'nav-settings',
      label: 'Settings',
      description: 'System settings and configuration',
      icon: <Settings className="w-5 h-5" />,
      category: 'Navigation',
      keywords: ['settings', 'configuration', 'preferences'],
      action: () => navigate('/settings'),
    },
  ];

  const actionCommands: CommandItem[] = [
    {
      id: 'action-new-order',
      label: 'Create New Order',
      description: 'Create a new production order',
      shortcut: '⌘N',
      icon: <Plus className="w-5 h-5" />,
      category: 'Actions',
      keywords: ['new', 'create', 'order', 'mo'],
      action: () => navigate('/orders?new=true'),
    },
    {
      id: 'action-refresh',
      label: 'Refresh Data',
      description: 'Refresh current page data',
      shortcut: '⌘R',
      icon: <RefreshCw className="w-5 h-5" />,
      category: 'Actions',
      keywords: ['refresh', 'reload', 'update'],
      action: () => window.location.reload(),
    },
    {
      id: 'action-print',
      label: 'Print Current Page',
      description: 'Print the current view',
      shortcut: '⌘P',
      icon: <Printer className="w-5 h-5" />,
      category: 'Actions',
      keywords: ['print', 'pdf'],
      action: () => window.print(),
    },
  ];

  return [...navigationCommands, ...actionCommands, ...additionalCommands];
}

