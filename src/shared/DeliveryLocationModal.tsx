import { useAppContext } from '../app/AppContext';
import { LocationPicker } from './LocationPicker';
export function DeliveryLocationModal() {
  const { setModal } = useAppContext();
  return <LocationPicker onDone={() => setModal('')} />;
}
