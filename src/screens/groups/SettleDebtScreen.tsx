import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../theme/colors';
import { ChevronLeft, Check, DollarSign, User, ArrowRight } from 'lucide-react-native';
import { db, auth } from '../../services/firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { sendPushNotification } from '../../services/notifications';

export default function SettleDebtScreen({ route, navigation }: any) {
  const { groupId, payerId, payerName, receiverId, receiverName, amount: totalDebt } = route.params;
  
  // Default to settling the full debt
  const [amountStr, setAmountStr] = useState(totalDebt.toString());
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    const settleAmount = parseFloat(amountStr);
    
    if (isNaN(settleAmount) || settleAmount <= 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập số tiền hợp lệ lớn hơn 0.');
      return;
    }

    if (settleAmount > totalDebt) {
      Alert.alert('Lưu ý', 'Số tiền thanh toán lớn hơn số nợ hiện tại. Bạn có chắc chắn muốn tiếp tục?', [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Tiếp tục', onPress: executeSettlement }
      ]);
    } else {
      executeSettlement();
    }
  };

  const executeSettlement = async () => {
    setLoading(true);
    const settleAmount = parseFloat(amountStr);
    
    try {
      // Create settlement invoice
      await addDoc(collection(db, 'groups', groupId, 'invoices'), {
        groupId,
        title: 'Thanh toán nợ',
        amount: settleAmount,
        paidBy: payerId,
        sharedBy: [receiverId],
        items: [],
        createdAt: serverTimestamp(),
        isSettlement: true,
      });

      // Send notification to the receiver
      if (receiverId !== auth.currentUser?.uid) {
        try {
          const groupSnap = await getDoc(doc(db, 'groups', groupId));
          const groupName = groupSnap.exists() ? groupSnap.data().name : 'Nhóm';
          
          await addDoc(collection(db, 'notifications'), {
            userId: receiverId,
            title: `💰 Nhận thanh toán: ${groupName}`,
            body: `${payerName} vừa thanh toán cho bạn ${settleAmount.toLocaleString()}đ.`,
            type: 'SETTLEMENT',
            isRead: false,
            dataPayload: { groupId },
            createdAt: serverTimestamp(),
          });

          const userSnap = await getDoc(doc(db, 'users', receiverId));
          if (userSnap.exists()) {
            const userData = userSnap.data();
            if (userData.pushToken && userData.notificationsEnabled !== false) {
              await sendPushNotification(
                userData.pushToken,
                `💰 Nhận thanh toán: ${groupName}`,
                `${payerName} vừa thanh toán cho bạn ${settleAmount.toLocaleString()}đ.`,
                { groupId }
              );
            }
          }
        } catch (err) {
          console.log('Lỗi gửi thông báo thanh toán:', err);
        }
      }

      Alert.alert('Thành công', 'Đã ghi nhận thanh toán!', [
        { text: 'OK', onPress: () => navigation.goBack() }
      ]);
    } catch (error: any) {
      console.error('Error settling debt:', error);
      Alert.alert('Lỗi', 'Không thể ghi nhận thanh toán. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.headerBtnText}>Hủy</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Xác nhận thanh toán</Text>
        <TouchableOpacity onPress={handleSave} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.primary} size="small" />
          ) : (
            <Text style={[styles.headerBtnText, { color: Colors.primary, fontWeight: 'bold' }]}>Xong</Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.content}>
          
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.label}>Người trả tiền</Text>
              <View style={styles.userBadge}>
                <Text style={styles.userBadgeText}>{payerName}</Text>
                <ChevronLeft color={Colors.dark.textSecondary} size={16} style={{ transform: [{ rotate: '180deg' }] }} />
              </View>
            </View>
            
            <View style={styles.divider} />
            
            <View style={styles.row}>
              <Text style={styles.label}>Người nhận tiền</Text>
              <View style={styles.userBadge}>
                <Text style={styles.userBadgeText}>{receiverName}</Text>
                <ChevronLeft color={Colors.dark.textSecondary} size={16} style={{ transform: [{ rotate: '180deg' }] }} />
              </View>
            </View>

            <View style={styles.divider} />
            
            <View style={styles.row}>
              <Text style={styles.label}>Tổng nợ hiện có</Text>
              <Text style={styles.totalDebtAmount}>{totalDebt.toLocaleString()} đ</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Số tiền thanh toán</Text>
            <View style={styles.inputContainer}>
              <Text style={styles.currencySymbol}>đ</Text>
              <TextInput
                style={styles.input}
                value={amountStr}
                onChangeText={setAmountStr}
                keyboardType="numeric"
                autoFocus
                selectionColor={Colors.primary}
              />
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#1e293b',
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  headerTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerBtnText: {
    color: Colors.dark.textSecondary,
    fontSize: 16,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginVertical: 4,
  },
  label: {
    color: '#94a3b8',
    fontSize: 15,
  },
  userBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  userBadgeText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  totalDebtAmount: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  sectionTitle: {
    color: '#94a3b8',
    fontSize: 14,
    marginBottom: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: Colors.primary,
    paddingBottom: 8,
  },
  currencySymbol: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: Colors.primary,
    fontSize: 32,
    fontWeight: 'bold',
    padding: 0,
  }
});
