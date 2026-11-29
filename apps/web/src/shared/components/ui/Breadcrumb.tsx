import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  href?: string;
  current?: boolean;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
  maxItems?: number;
}

export function Breadcrumb({ items, className = '', maxItems = 5 }: BreadcrumbProps) {
  // If items exceed maxItems, show first, ellipsis, and last items
  const displayItems = items.length > maxItems
    ? [
        items[0],
        { label: '...', href: undefined, current: false },
        ...items.slice(-(maxItems - 1)),
      ]
    : items;

  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex items-center gap-1.5 flex-wrap text-sm">
        {displayItems.map((item, index) => (
          <li key={item.href || item.label + index} className="flex items-center gap-1.5">
            {index > 0 && (
              <ChevronRight
                className="w-3.5 h-3.5 text-[var(--color-text-muted)] flex-shrink-0"
                aria-hidden="true"
              />
            )}
            {item.href && !item.current ? (
              <Link
                to={item.href}
                className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] font-medium transition-colors"
                aria-current={item.current ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ) : (
              <span
                className={`font-medium ${item.current ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)]'}`}
                aria-current={item.current ? 'page' : undefined}
              >
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// Helper to generate breadcrumbs manually or from route
export function useBreadcrumb() {
  return {
    build: (segments: Array<{ label: string; path?: string }>) => {
      const items: BreadcrumbItem[] = [];
      let currentPath = '';

      segments.forEach((segment, index) => {
        if (segment.path) {
          currentPath += segment.path;
          items.push({
            label: segment.label,
            href: currentPath,
            current: index === segments.length - 1,
          });
        } else {
          items.push({
            label: segment.label,
            current: true,
          });
        }
      });

      return items;
    },
  };
}