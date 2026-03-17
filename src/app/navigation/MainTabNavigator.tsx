// src/app/navigation/MainTabNavigator.tsx
import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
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
  const unreadCount = useNotificationsStore((state) =>
    state.reminderOrder
      .map((id) => state.remindersById[id])
      .filter((item) => Boolean(item) && !item?.read && !item?.deleted).length,
  );

  return (
    <Tab.Navigator
      screenOptions={{
        headerTitleAlign: 'center',
        headerStyle: {
          backgroundColor: theme.colors.surface,
        },
        headerTintColor: theme.colors.text,
        headerShadowVisible: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          height: 64,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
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