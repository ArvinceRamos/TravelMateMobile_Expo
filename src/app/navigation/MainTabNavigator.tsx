// src/app/navigation/MainTabNavigator.tsx
import React from 'react';
import { Platform, Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../providers/ThemeProvider';
import { TAB_LABELS } from '../../config/constants';
import ChatHomeScreen from '../../features/chat/screens/ChatHomeScreen';
import SavedItinerariesScreen from '../../features/itineraries/screens/SavedItinerariesScreen';
import MapScreen from '../../features/maps/screens/MapScreen';
import NotificationsScreen from '../../features/notifications/screens/NotificationsScreen';
import { useNotificationsStore } from '../../store/notifications.store';
import SettingsScreen from '../../features/settings/screens/SettingsScreen';

export type MainTabParamList = {
  Chat: undefined;
  Itineraries: undefined;
  Maps: undefined;
  Notifications: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const unreadCount = useNotificationsStore((state) =>
    state.reminderOrder
      .map((id) => state.remindersById[id])
      .filter((item) => Boolean(item) && !item?.read && !item?.deleted).length,
  );

  const bottomInset = Math.max(insets.bottom + 6, Platform.OS === 'android' ? 18 : 14);

  return (
    <Tab.Navigator
      screenOptions={{
        headerTitleAlign: 'center',
        headerStyle: {
          backgroundColor: theme.colors.background,
        },
        headerTintColor: theme.colors.text,
        headerTitleStyle: {
          fontSize: theme.fontSize.md,
          fontWeight: '700',
        },
        headerShadowVisible: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.colors.text,
        tabBarActiveBackgroundColor: theme.colors.primarySoft,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.background,
          borderTopColor: theme.colors.border,
          borderTopWidth: 1,
          height: 64 + bottomInset,
          paddingTop: 8,
          paddingBottom: bottomInset,
          paddingHorizontal: 10,
        },
        tabBarItemStyle: {
          marginHorizontal: 4,
          borderRadius: theme.radius.lg,
          paddingTop: 2,
          paddingBottom: 2,
        },
        tabBarLabelStyle: {
          fontSize: theme.fontSize.xs,
          fontWeight: '700',
          marginBottom: 2,
        },
        sceneStyle: {
          backgroundColor: theme.colors.background,
        },
      }}
    >
      <Tab.Screen
        name="Chat"
        component={ChatHomeScreen}
        options={{
          title: 'Travel Chat',
          tabBarLabel: TAB_LABELS.chat,
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>💬</Text>,
        }}
      />
      <Tab.Screen
        name="Itineraries"
        component={SavedItinerariesScreen}
        options={{
          title: 'Saved Itineraries',
          tabBarLabel: TAB_LABELS.itineraries,
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>🗂️</Text>,
        }}
      />
      <Tab.Screen
        name="Maps"
        component={MapScreen}
        options={{
          title: 'Maps',
          tabBarLabel: TAB_LABELS.maps,
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>🗺️</Text>,
        }}
      />
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          title: 'Notifications',
          tabBarLabel: TAB_LABELS.notifications,
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>🔔</Text>,
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: theme.colors.primary,
            color: theme.colors.text,
            fontSize: theme.fontSize.xs,
            fontWeight: '700',
          },
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          tabBarLabel: TAB_LABELS.settings,
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⚙️</Text>,
        }}
      />
    </Tab.Navigator>
  );
}