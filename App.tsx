import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedSplash } from './src/components/AnimatedSplash';
import { AppProvider, useTheme } from './src/context/AppContext';
import { FeedbackProvider } from './src/context/FeedbackContext';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const Tab = createBottomTabNavigator();

function AppNavigator() {
  const { colors, isDark } = useTheme();
  const [showSplash, setShowSplash] = useState(true);

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: colors.bg,
          card: colors.surface,
          border: colors.border,
          primary: colors.primary,
          text: colors.text,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: colors.bg,
          card: colors.surface,
          border: colors.border,
          primary: colors.primary,
          text: colors.text,
        },
      };

  return (
    <>
      <StatusBar style={showSplash ? 'light' : isDark ? 'light' : 'dark'} />
      <NavigationContainer theme={navTheme}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            animation: 'shift',
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.textMuted,
            tabBarStyle: {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              height: 64,
              paddingBottom: 9,
              paddingTop: 7,
            },
            tabBarLabelStyle: {
              fontSize: 11,
              fontWeight: '600',
            },
            tabBarIcon: ({ focused, color, size }) => {
              let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
              if (route.name === 'Home') {
                iconName = focused ? 'home' : 'home-outline';
              } else if (route.name === 'Scan') {
                iconName = focused ? 'scan' : 'scan-outline';
              } else if (route.name === 'Expenses') {
                iconName = focused ? 'wallet' : 'wallet-outline';
              } else if (route.name === 'Settings') {
                iconName = focused ? 'settings' : 'settings-outline';
              }
              return <Ionicons name={iconName} size={focused ? size + 2 : size} color={color} />;
            },
          })}
        >
          <Tab.Screen name="Home" component={HomeScreen} />
          <Tab.Screen name="Scan" component={ScanScreen} />
          <Tab.Screen name="Expenses" component={ExpensesScreen} />
          <Tab.Screen name="Settings" component={SettingsScreen} />
        </Tab.Navigator>
      </NavigationContainer>

      {showSplash && (
        <AnimatedSplash isDark={isDark} onFinish={() => setShowSplash(false)} />
      )}
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <FeedbackProvider>
          <AppNavigator />
        </FeedbackProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
