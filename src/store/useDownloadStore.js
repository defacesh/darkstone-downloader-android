import { create } from 'zustand';

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const useDownloadStore = create((set, get) => ({
  queue: [],
  library: [],

  addToQueue: (item) => {
    const entry = {
      id: newId(),
      status: 'queued',
      progress: 0,
      speed: '',
      eta: '',
      error: null,
      createdAt: new Date().toISOString(),
      ...item,
    };
    set((s) => ({ queue: [entry, ...s.queue] }));
    return entry.id;
  },

  updateItem: (id, patch) => set((s) => ({
    queue: s.queue.map((it) => (it.id === id ? { ...it, ...patch } : it)),
  })),

  markCompleted: (id, patch = {}) => {
    const item = get().queue.find((it) => it.id === id);
    if (!item) return;
    const completed = { ...item, ...patch, status: 'completed', progress: 100, completedAt: new Date().toISOString() };
    set((s) => ({
      queue: s.queue.map((it) => (it.id === id ? completed : it)),
      library: [completed, ...s.library.filter((x) => x.id !== id)],
    }));
  },

  removeFromQueue: (id) => set((s) => ({ queue: s.queue.filter((it) => it.id !== id) })),
  clearCompleted: () => set((s) => ({ queue: s.queue.filter((it) => it.status !== 'completed' && it.status !== 'cancelled' && it.status !== 'failed') })),
  clearQueue: () => set({ queue: [] }),
  clearLibrary: () => set({ library: [] }),
  setQueue: (queue) => set({ queue: Array.isArray(queue) ? queue : [] }),
  setLibrary: (library) => set({ library: Array.isArray(library) ? library : [] }),
  removeFromLibrary: (id) => set((s) => ({ library: s.library.filter((it) => it.id !== id) })),
}));
