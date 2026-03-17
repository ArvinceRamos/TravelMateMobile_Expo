// src/app/navigation/navigationRef.ts
import { createNavigationContainerRef } from '@react-navigation/native';
import type { MainTabParamList } from './MainTabNavigator';

export const navigationRef = createNavigationContainerRef<MainTabParamList>();

export function navigateToTab(name: keyof MainTabParamList) {
  if (!navigationRef.isReady()) return false;

  navigationRef.navigate({
    name,
    params: undefined,
  });

  return true;
}