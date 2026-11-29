import { Redirect } from 'expo-router';
import { useAppStore } from '../src/shared/useAppStore';

export default function IndexRoute() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  return <Redirect href={isAuthenticated ? '/(tabs)/dashboard' : '/login'} />;
}
