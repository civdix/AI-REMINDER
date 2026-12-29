import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors} from '../theme/colors';

const MENU = [
  {screen: 'Memories', icon: '💎', title: 'Memories', sub: 'MEMORY, NOTE, TASK, EVENT vault'},
  {screen: 'Tasks', icon: '✅', title: 'Tasks', sub: 'Pending commitments & deadlines'},
  {screen: 'Conversations', icon: '💬', title: 'Conversation History', sub: 'Transcripts & source context'},
  {screen: 'Calendar', icon: '📅', title: 'Calendar & Birthdays', sub: 'Upcoming events & suggestions'},
  {screen: 'People', icon: '👥', title: 'People Memory', sub: 'Teacher, Rahul, Agent profiles'},
  {screen: 'Privacy', icon: '🛡️', title: 'Privacy Center', sub: 'Encryption, PIN lock, retention & delete'},
  {screen: 'Settings', icon: '⚙️', title: 'Settings', sub: 'Server URL, voice & demo data'},
];

export const MoreScreen: React.FC<{navigation: any}> = ({navigation}) => (
  <ScrollView style={{flex: 1, backgroundColor: colors.bg}} contentContainerStyle={styles.container}>
    {MENU.map((m) => (
      <TouchableOpacity key={m.screen} style={styles.row} onPress={() => navigation.navigate(m.screen)}>
        <Text style={styles.icon}>{m.icon}</Text>
        <View style={{flex: 1}}>
          <Text style={styles.title}>{m.title}</Text>
          <Text style={styles.sub}>{m.sub}</Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </TouchableOpacity>
    ))}
  </ScrollView>
);

const styles = StyleSheet.create({
  container: {padding: 16, gap: 10},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {fontSize: 22},
  title: {fontSize: 15, fontWeight: '700', color: colors.text},
  sub: {fontSize: 12, color: colors.muted, marginTop: 2},
  arrow: {fontSize: 22, color: colors.muted},
});
