import { useLocalSearchParams } from 'expo-router';
import { HomeLayoutScreen } from '../features/home/HomeLayoutScreen';

export default function HomeLayoutRoute() {
  return <HomeLayoutScreen showAdd={useLocalSearchParams<{ add?: string }>().add === '1'} />;
}
