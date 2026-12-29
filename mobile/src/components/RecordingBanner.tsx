import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors} from '../theme/colors';

interface Props {
  active: boolean;
  seconds: number;
}

export function formatClock(total: number): string {
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const RecordingBanner: React.FC<Props> = ({active, seconds}) => {
  if (!active) {
    return null;
  }
  return (
    <View style={styles.bar}>
      <View style={styles.dot} />
      <Text style={styles.label}>RECORDING</Text>
      <Text style={styles.timer}>{formatClock(seconds)}</Text>
      <Text style={styles.note}>Visible consent mode</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.dangerDark,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {width: 9, height: 9, borderRadius: 5, backgroundColor: '#FFFFFF'},
  label: {color: '#FFFFFF', fontWeight: '800', fontSize: 12, letterSpacing: 0.6},
  timer: {color: '#FFFFFF', fontWeight: '700', fontSize: 12},
  note: {color: 'rgba(255,255,255,0.85)', fontSize: 11},
});
