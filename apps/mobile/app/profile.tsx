import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConflictResolutionModal } from '../src/shared/components/ConflictResolutionModal';
import { ProfileScreen } from '../src/platform/authentication/ProfileScreen';

export default function ProfileRoute() {
  const queryClient = useQueryClient();
  const [conflictsOpen, setConflictsOpen] = useState(false);

  return (
    <>
      <ProfileScreen onOpenConflicts={() => setConflictsOpen(true)} />
      <ConflictResolutionModal
        visible={conflictsOpen}
        onClose={() => setConflictsOpen(false)}
        onResolved={() => {
          void queryClient.invalidateQueries();
        }}
      />
    </>
  );
}
