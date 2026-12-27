import React from 'react';
import { type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatefulButton } from '@/components/ui/StatefulButton';
import { Modal, ModalBody, ModalError, ModalFooter } from './Modal';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  icon: LucideIcon;
  title: string;
  subtitle?: React.ReactNode;
  message: string;
  confirmLabel: string;
  /** Shown on the confirm button while busy. */
  busyLabel?: string;
  isBusy?: boolean;
  error?: string | null;
}

/** Asks before something that is hard to undo. Cancel is focused first. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  icon,
  title,
  subtitle,
  message,
  confirmLabel,
  busyLabel = 'Working…',
  isBusy = false,
  error,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    subtitle={subtitle}
    icon={icon}
    size="sm"
    tone="danger"
    isBusy={isBusy}
  >
    <ModalBody className="gap-4">
      <p className="text-sm leading-relaxed text-content-secondary">{message}</p>
      {error && <ModalError>{error}</ModalError>}
    </ModalBody>
    <ModalFooter>
      <Button data-autofocus disabled={isBusy} onClick={onClose}>
        Cancel
      </Button>
      <StatefulButton
        variant="danger"
        status={isBusy ? 'loading' : 'idle'}
        loadingLabel={busyLabel}
        onClick={onConfirm}
      >
        {confirmLabel}
      </StatefulButton>
    </ModalFooter>
  </Modal>
);
