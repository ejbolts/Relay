import { BodyScreen } from '../../features/body/BodyScreen';
import { DeferredTab } from '../../ui/DeferredTab';

export default function Body() {
  return (
    <DeferredTab order={3}>
      <BodyScreen />
    </DeferredTab>
  );
}
