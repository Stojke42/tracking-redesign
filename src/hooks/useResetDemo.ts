import { useNavigate } from 'react-router-dom';
import { useDb } from '@/store/db';
import { confirmDialog, toast } from '@/store/toast';
import { useUi, defaultFilters } from '@/store/ui';

export function useResetDemo() {
  const reset = useDb((s) => s.resetDemo);
  const nav = useNavigate();
  return async () => {
    const ok = await confirmDialog({
      title: 'Vratiti podatke na početno stanje?',
      description: 'Sve izmene (vozila, grupe, lokacije, zadaci, alarmi…) biće obrisane i vraćeno početno stanje baze.',
      confirmLabel: 'Resetuj podatke',
    });
    if (!ok) return;
    reset();
    useUi.setState({ selectedVehicleIds: [], selectedRouteId: null, filters: defaultFilters(), highlightRouteIds: [], highlightPoint: null });
    toast.success('Podaci su vraćeni na početno stanje', 'Baza je ponovo učitana.');
    nav('/');
  };
}
