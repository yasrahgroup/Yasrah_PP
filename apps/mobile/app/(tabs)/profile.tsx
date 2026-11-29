import React, { useState } from 'react';
import { ConflictResolutionModal } from '../../src/shared/components/ConflictResolutionModal';
import { ProfileScreen } from '../../src/platform/authentication/ProfileScreen';

export default function ProfileTab() {
  const [conflictsOpen, setConflictsOpen] = useState(false);
  return (
    <>
      <ProfileScreen onOpenConflicts={() => setConflictsOpen(true)} />
      <ConflictResolutionModal
        visible={conflictsOpen}
        onClose={() => setConflictsOpen(false)}
        onResolved={() => {}}
      />
    </>
  );
}
