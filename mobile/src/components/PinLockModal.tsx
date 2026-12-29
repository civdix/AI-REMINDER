import React, {useState} from 'react';
import {Modal, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';

export const PinLockModal: React.FC = () => {
  const {locked, unlockWithPin} = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleUnlock = async () => {
    setError('');
    const ok = await unlockWithPin(pin);
    if (!ok) {
      setError('Incorrect PIN.');
    } else {
      setPin('');
    }
  };

  return (
    <Modal visible={locked} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.icon}>🔒</Text>
          <Text style={styles.title}>App Locked</Text>
          <Text style={styles.sub}>Enter your Privacy PIN to access your memories.</Text>
          <TextInput
            value={pin}
            onChangeText={setPin}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={12}
            placeholder="PIN"
            style={styles.input}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TouchableOpacity style={styles.btn} onPress={handleUnlock}>
            <Text style={styles.btnText}>Unlock</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {flex: 1, backgroundColor: 'rgba(15,23,42,0.85)', justifyContent: 'center', padding: 24},
  card: {backgroundColor: colors.surface, borderRadius: 20, padding: 24, alignItems: 'center'},
  icon: {fontSize: 40, marginBottom: 8},
  title: {fontSize: 22, fontWeight: '800', color: colors.text},
  sub: {color: colors.muted, fontSize: 13, marginTop: 4, textAlign: 'center'},
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 20,
    letterSpacing: 6,
    textAlign: 'center',
    marginTop: 16,
    color: colors.text,
  },
  error: {color: colors.danger, marginTop: 8, fontSize: 13},
  btn: {
    width: '100%',
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  btnText: {color: '#FFFFFF', fontWeight: '700', fontSize: 15},
});
