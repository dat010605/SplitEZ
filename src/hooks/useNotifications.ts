import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync } from '../services/notifications';

export const useNotifications = () => {
  const [expoPushToken, setExpoPushToken] = useState<string | undefined>('');
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  useEffect(() => {
    // 1. Register categories for actionable notifications (only on Native)
    if (Platform.OS !== 'web') {
      Notifications.setNotificationCategoryAsync('PAYMENT_CONFIRMATION', [
        {
          identifier: 'CONFIRM',
          buttonTitle: 'Xác nhận',
          options: {
            opensAppToForeground: false,
          },
        },
        {
          identifier: 'REJECT',
          buttonTitle: 'Từ chối',
          options: {
            isDestructive: true,
            opensAppToForeground: false,
          },
        },
      ]);
    }

    // 2. Request token
    registerForPushNotificationsAsync().then(token => setExpoPushToken(token));

    // 3. Listener when app is foregrounded
    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      setNotification(notification);
    });

    // 4. Listener for user interaction (tapping notification or actionable buttons)
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const { actionIdentifier, notification } = response;
      const data = notification.request.content.data;
      
      if (actionIdentifier === 'CONFIRM') {
        console.log('User confirmed payment for txn:', data.transactionId);
        // TODO: Call API or Firestore to update transaction status to CONFIRMED
      } else if (actionIdentifier === 'REJECT') {
        console.log('User rejected payment for txn:', data.transactionId);
        // TODO: Call API or Firestore to update transaction status to REJECTED
      } else {
        console.log('User tapped the notification body, navigate to screen:', data.screen);
        // TODO: Use navigation to open specific screen based on data payload
      }
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  return { expoPushToken, notification };
};
