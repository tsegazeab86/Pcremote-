import React from 'react';
import { Tabs } from 'expo-router';
import { CustomTabBar } from '../../components/navigation/CustomTabBar';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <CustomTabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="touchpad" />
      <Tabs.Screen name="keyboard" />
      <Tabs.Screen name="screen" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
