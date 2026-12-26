import type { ExpenseEntry, Folder, Tracker } from '../types';

export function createSeedData(): {
  folders: Folder[];
  trackers: Tracker[];
  entries: ExpenseEntry[];
} {
  return {
    folders: [],
    trackers: [
      {
        id: 'tracker-general',
        name: 'General Expenses',
        folderId: null,
        type: 'Expense',
        color: '#0071E3',
        sortOrder: 0,
        createdAt: Date.now(),
      },
    ],
    entries: [],
  };
}
