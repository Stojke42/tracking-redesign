import { create } from 'zustand';
import type { VehicleLive } from '@/types';

interface LiveState {
  positions: Record<string, VehicleLive>;
  tick: number;
  setPositions: (p: Record<string, VehicleLive>) => void;
}

export const useLive = create<LiveState>((set) => ({
  positions: {},
  tick: 0,
  setPositions: (positions) => set((s) => ({ positions, tick: s.tick + 1 })),
}));
