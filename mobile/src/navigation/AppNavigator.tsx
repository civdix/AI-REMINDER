import React from 'react';
import {ActivityIndicator, Text, View} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';

import {LoginScreen} from '../screens/LoginScreen';
import {RegisterScreen} from '../screens/RegisterScreen';
import {DashboardScreen} from '../screens/DashboardScreen';
import {AskMemoryScreen} from '../screens/AskMemoryScreen';
import {RecordScreen} from '../screens/RecordScreen';
import {RemindersScreen} from '../screens/RemindersScreen';
import {MoreScreen} from '../screens/MoreScreen';
import {MemoriesScreen} from '../screens/MemoriesScreen';
import {TasksScreen} from '../screens/TasksScreen';
import {ConversationsScreen} from '../screens/ConversationsScreen';
import {CalendarScreen} from '../screens/CalendarScreen';
import {PeopleScreen} from '../screens/PeopleScreen';
import {PrivacyScreen} from '../screens/PrivacyScreen';
import {SettingsScreen} from '../screens/SettingsScreen';

const AuthStack = createNativeStackNavigator();
const RootStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function TabIcon({icon}: {icon: string}) {
  return <Text style={{fontSize: 18}}>{icon}</Text>;
}

const MainTabs = () => (
  <Tab.Navigator
    screenOptions={{
      headerStyle: {backgroundColor: colors.surface},
      headerTitleStyle: {fontWeight: '800', color: colors.text},
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: {height: 62, paddingBottom: 8, paddingTop: 6},
    }}>
    <Tab.Screen
      name="Dashboard"
      component={DashboardScreen}
      options={{title: 'AI REMINDER', tabBarLabel: 'Home', tabBarIcon: () => <TabIcon icon="🏠" />}}
    />
    <Tab.Screen
      name="Ask"
      component={AskMemoryScreen}
      options={{title: 'Ask My Memory', tabBarLabel: 'Ask', tabBarIcon: () => <TabIcon icon="🧠" />}}
    />
    <Tab.Screen
      name="Record"
      component={RecordScreen}
      options={{title: 'Record Conversation', tabBarLabel: 'Talk', tabBarIcon: () => <TabIcon icon="🎙️" />}}
    />
    <Tab.Screen
      name="Reminders"
      component={RemindersScreen}
      options={{title: 'Reminders', tabBarLabel: 'Alerts', tabBarIcon: () => <TabIcon icon="⏰" />}}
    />
    <Tab.Screen
      name="More"
      component={MoreScreen}
      options={{title: 'More', tabBarLabel: 'More', tabBarIcon: () => <TabIcon icon="☰" />}}
    />
  </Tab.Navigator>
);

export const AppNavigator: React.FC = () => {
  const {user, loading} = useAuth();

  if (loading) {
    return (
      <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg}}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {user ? (
        <RootStack.Navigator
          screenOptions={{
            headerStyle: {backgroundColor: colors.surface},
            headerTitleStyle: {fontWeight: '800', color: colors.text},
            headerTintColor: colors.primary,
          }}>
          <RootStack.Screen name="MainTabs" component={MainTabs} options={{headerShown: false}} />
          <RootStack.Screen name="Memories" component={MemoriesScreen} />
          <RootStack.Screen name="Tasks" component={TasksScreen} />
          <RootStack.Screen name="Conversations" component={ConversationsScreen} options={{title: 'History'}} />
          <RootStack.Screen name="Calendar" component={CalendarScreen} />
          <RootStack.Screen name="People" component={PeopleScreen} options={{title: 'People Memory'}} />
          <RootStack.Screen name="Privacy" component={PrivacyScreen} options={{title: 'Privacy Center'}} />
          <RootStack.Screen name="Settings" component={SettingsScreen} />
        </RootStack.Navigator>
      ) : (
        <AuthStack.Navigator screenOptions={{headerShown: false}}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
  );
};
