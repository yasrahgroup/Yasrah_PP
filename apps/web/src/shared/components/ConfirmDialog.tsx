import { ConfirmModal } from './ui/Modal';

export { ConfirmModal };

// Re-export with old name for backward compatibility
export function ConfirmDialog(props: Parameters<typeof ConfirmModal>[0]) {
  return <ConfirmModal {...props} />;
}