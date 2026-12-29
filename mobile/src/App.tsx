import React from 'react';
import {StatusBar, StyleSheet, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {PinLockModal} from './components/PinLockModal';
import {RecordingBanner} from './components/RecordingBanner';
import {TriggerModal} from './components/TriggerModal';
import {AuthProvider, useAuth} from './context/AuthContext';
import {AppNavigator} from './navigation/AppNavigator';
import {colors} from './theme/colors';

const Shell: React.FC = () => {
  const {isRecording, recordingSeconds} = useAuth();
  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <RecordingBanner active={isRecording} seconds={recordingSeconds} />
      <AppNavigator />
      <TriggerModal />
      <PinLockModal />
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.bg},
});
