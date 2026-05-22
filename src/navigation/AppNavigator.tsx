// @ts-nocheck
import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, ActivityIndicator } from 'react-native';
import { MessageCircle, User, Bell } from 'lucide-react-native';

// Screens
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import GroupListScreen from '../screens/groups/GroupListScreen';
import CreateGroupScreen from '../screens/groups/CreateGroupScreen';
import GroupDetailScreen from '../screens/groups/GroupDetailScreen';
import AddInvoiceScreen from '../screens/groups/AddInvoiceScreen';
import ScanQRScreen from '../screens/groups/ScanQRScreen';
import DebtSummaryScreen from '../screens/groups/DebtSummaryScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import AccountSettingsScreen from '../screens/profile/AccountSettingsScreen';
import NotificationScreen from '../screens/profile/NotificationScreen';
import SettleDebtScreen from '../screens/groups/SettleDebtScreen';

// Store & Firebase
import { useAuthStore } from '../store/useAuthStore';
import { auth, db } from '../services/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { Colors } from '../theme/colors';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const AuthStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Login" component={LoginScreen} />
    <Stack.Screen name="Register" component={RegisterScreen} />
  </Stack.Navigator>
);

const TabNavigator = () => {
  const { user } = useAuthStore();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', user.uid),
      where('isRead', '==', false)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setUnreadCount(snapshot.size);
    }, (error) => {
      console.log('Error listening to unread notifications count:', error);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color, size }) => {
          if (route.name === 'Chat') {
            return <MessageCircle color={color} size={size} />;
          } else if (route.name === 'Thông báo') {
            return <Bell color={color} size={size} />;
          } else if (route.name === 'Hồ sơ') {
            return <User color={color} size={size} />;
          }
        },
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.dark.textSecondary,
        tabBarStyle: {
          backgroundColor: Colors.dark.surface,
          borderTopColor: Colors.dark.border,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen name="Chat" component={GroupListScreen} />
      <Tab.Screen 
        name="Thông báo" 
        component={NotificationScreen} 
        options={unreadCount > 0 ? { tabBarBadge: unreadCount } : undefined}
      />
      <Tab.Screen name="Hồ sơ" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

const MainStack = () => (
  <Stack.Navigator 
    screenOptions={{ 
      headerStyle: { backgroundColor: Colors.dark.surface },
      headerTintColor: Colors.dark.text,
      headerTitleStyle: { fontWeight: 'bold' },
      headerShadowVisible: false,
    }}
  >
    <Stack.Screen name="Main" component={TabNavigator} options={{ headerShown: false }} />
    <Stack.Screen name="Create Group" component={CreateGroupScreen} options={{ headerShown: false }} />
    <Stack.Screen name="Group Detail" component={GroupDetailScreen} options={{ headerShown: false }} />
    <Stack.Screen name="Scan QR" component={ScanQRScreen} options={{ headerShown: false }} />
    <Stack.Screen name="Debt Summary" component={DebtSummaryScreen} options={{ headerShown: false }} />
    <Stack.Screen name="Add Invoice" component={AddInvoiceScreen} options={{ headerShown: false }} />
    <Stack.Screen name="Settle Debt" component={SettleDebtScreen} options={{ headerShown: false, presentation: 'modal' }} />
    <Stack.Screen name="Account Settings" component={AccountSettingsScreen} options={{ headerShown: false }} />
  </Stack.Navigator>
);

export default function AppNavigator() {
  const { user, isLoading, setUser, setIsLoading } = useAuthStore();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      console.log('Auth State Changed:', firebaseUser ? 'User Logged In' : 'No User');
      setUser(firebaseUser);
      setIsLoading(false);
    });

    return unsubscribe;
  }, []);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.dark.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {user ? <MainStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
