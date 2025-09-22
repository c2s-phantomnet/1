import React, { useEffect, useState, FC } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  View,
  ActivityIndicator,
  StyleSheet,
  Text,
  Alert,
} from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font'; // For icon fonts
import Constants from 'expo-constants'; // For app.json config

// Import navigation
import AppNavigator from './src/navigation/AppNavigator';

// Import auth context
import { AuthProvider, useAuth } from './src/contexts/AuthContext';

// Import constants for theming
import { COLORS } from './src/constants';

// Prevent splash from auto-hiding (we control it manually)
SplashScreen.preventAutoHideAsync();

// Simple Error Boundary Component
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error('App Error Boundary:', error);
    // Optional: Send to logging service (e.g., Sentry)
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>
            Something went wrong: {this.state.error?.message}
          </Text>
          <Text style={styles.errorSubtext}>Please restart the app.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

// Loading component (enhanced with app name)
const LoadingScreen: FC = () => {
  const appName = Constants.expoConfig?.name || 'PhantomNet Mobile';
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={COLORS.primary} />
      <Text style={styles.loadingText}>{appName} Loading...</Text>
    </View>
  );
};

// Error screen for font failures
const ErrorScreen: FC<{ message: string }> = ({ message }) => (
  <View style={styles.errorContainer}>
    <Text style={styles.errorText}>{message}</Text>
    <Text style={styles.errorSubtext}>Check your internet and restart.</Text>
  </View>
);

// Main app content with auth and fonts
const AppContent: FC = () => {
  const { isLoading: authLoading } = useAuth();

  // Load icon fonts (e.g., for @expo/vector-icons)
  const [fontsLoaded] = useFonts({
    'MaterialIcons': require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialIcons.ttf'),
    'Ionicons': require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf'),
    // Add more as needed (e.g., FontAwesome)
  });

  const [appIsReady, setAppIsReady] = useState(false);

  useEffect(() => {
    async function prepare() {
      try {
        // Wait for fonts and auth
        await Promise.all([
          fontsLoaded ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, 1000)), // Fallback if useFonts fails
        ]);
      } catch (e) {
        console.warn('App preparation error:', e);
      } finally {
        setAppIsReady(true);
        await SplashScreen.hideAsync(); // Hide splash once ready
      }
    }

    if (authLoading || !fontsLoaded) {
      prepare(); // Run when conditions met
    }
  }, [authLoading, fontsLoaded]);

  // Log C2 config for debugging (access via Constants.expoConfig.extra.appConfig.c2Server)
  useEffect(() => {
    if (appIsReady && Constants.expoConfig?.extra?.appConfig?.c2Server) {
      const c2Config = Constants.expoConfig.extra.appConfig.c2Server;
      console.log('C2 Server Config Loaded:', typeof c2Config === 'string' ? c2Config : c2Config.host || 'Configured');
      // Example: Initialize C2 connection here (e.g., WebSocket)
      // const ws = new WebSocket(`wss://${c2Config.host}:${c2Config.port}`);
    }
  }, [appIsReady]);

  if (!appIsReady || authLoading || !fontsLoaded) {
    return <LoadingScreen />;
  }

  if (!fontsLoaded) {
    return <ErrorScreen message="Failed to load fonts. Icons may not display." />;
  }

  return <AppNavigator />;
};

// Root App Component
const App: FC = () => {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <AuthProvider>
          <AppContent />
          <StatusBar style="light" backgroundColor={COLORS.primary} />
        </AuthProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
};

export default App;

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 18,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: COLORS.primary,
    textAlign: 'center',
    marginBottom: 8,
  },
  errorSubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
});
