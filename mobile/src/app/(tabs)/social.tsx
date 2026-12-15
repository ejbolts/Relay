import { SocialScreen } from '../../features/social/SocialScreen';
import { DeferredTab } from '../../ui/DeferredTab';

export default function Social() {
  return (
    <DeferredTab order={2}>
      <SocialScreen />
    </DeferredTab>
  );
}
