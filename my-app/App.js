import { useEffect, useRef } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';

import { SessionProvider } from './src/context/SessionContext';
import WelcomeScreen               from './src/screens/WelcomeScreen';
import CountryScreen               from './src/screens/CountryScreen';
import VehicleRegistrationScreen   from './src/screens/VehicleRegistrationScreen';
import EmergencyContactsSetupScreen from './src/screens/EmergencyContactsSetupScreen';
import DashboardScreen             from './src/screens/DashboardScreen';
import SessionScreen               from './src/screens/SessionScreen';
import CheckinScreen               from './src/screens/CheckinScreen';
import SOSScreen                   from './src/screens/SOSScreen';
import BystanderScreen             from './src/screens/BystanderScreen';
import AccidentReportScreen        from './src/screens/AccidentReportScreen';
import SettingsScreen              from './src/screens/SettingsScreen';
import { registerBackgroundFetch } from './src/services/backgroundTasks';

export const navigationRef = createNavigationContainerRef();

// Handle notifications while app is foregrounded
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge:  false,
  }),
});

const Stack = createNativeStackNavigator();

export default function App() {
  const notifSubRef = useRef(null);

  useEffect(() => {
    registerBackgroundFetch();

    notifSubRef.current = Notifications.addNotificationResponseReceivedListener(response => {
      const screen = response.notification.request.content.data?.screen;
      if (screen && navigationRef.isReady()) navigationRef.navigate(screen);
    });

    return () => notifSubRef.current?.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <NavigationContainer ref={navigationRef}>
          <StatusBar style="light" />
          <Stack.Navigator
            screenOptions={{
              headerShown:  false,
              animation:    'slide_from_right',
              contentStyle: { backgroundColor: '#05050A' },
            }}
            initialRouteName="Welcome"
          >
            {/* ── Splash ── */}
            <Stack.Screen
              name="Welcome"
              component={WelcomeScreen}
              options={{ animation: 'fade' }}
            />

            {/* ── Onboarding (3 steps) ── */}
            <Stack.Screen
              name="Country"
              component={CountryScreen}
              options={{ animation: 'fade' }}
            />
            <Stack.Screen
              name="VehicleRegistration"
              component={VehicleRegistrationScreen}
            />
            <Stack.Screen
              name="EmergencyContactsSetup"
              component={EmergencyContactsSetupScreen}
            />

            {/* ── Main app ── */}
            <Stack.Screen name="Dashboard"  component={DashboardScreen} />
            <Stack.Screen name="Session"    component={SessionScreen} />
            <Stack.Screen
              name="Checkin"
              component={CheckinScreen}
              options={{ animation: 'slide_from_bottom', presentation: 'modal' }}
            />
            <Stack.Screen
              name="SOS"
              component={SOSScreen}
              options={{ animation: 'slide_from_bottom', presentation: 'modal' }}
            />
            <Stack.Screen
              name="Bystander"
              component={BystanderScreen}
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="AccidentReport"
              component={AccidentReportScreen}
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{ animation: 'slide_from_right' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
