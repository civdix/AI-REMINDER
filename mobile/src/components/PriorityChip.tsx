import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {priorityMeta} from '../theme/colors';

export const PriorityChip: React.FC<{priority: string}> = ({priority}) => {
  const key = (priority || 'medium').toLowerCase();
  const meta = priorityMeta[key] || priorityMeta.memory;
  return (
    <View style={[styles.chip, {backgroundColor: meta.bg}]}>
      <Text style={[styles.text, {color: meta.fg}]}>
        {meta.emoji} {key.toUpperCase()}
      </Text>
    </View>
  );
};

export const TagChip: React.FC<{label: string; bg?: string; fg?: string}> = ({
  label,
  bg = '#EEF2FF',
  fg = '#4F46E5',
}) => (
  <View style={[styles.chip, {backgroundColor: bg}]}>
    <Text style={[styles.text, {color: fg}]}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  text: {fontSize: 10, fontWeight: '700'},
});
