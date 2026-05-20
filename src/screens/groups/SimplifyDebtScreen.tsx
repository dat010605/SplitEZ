import React, { useMemo } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ArrowRight } from 'lucide-react-native';
import { simplifyRawDebts, RawTransaction } from '../../utils/debtOptimizer';
import { Colors } from '../../theme/colors';

const rawDebts: RawTransaction[] = [
  { debtor: "UserA", creditor: "UserB", amount: 50000 },
  { debtor: "UserB", creditor: "UserC", amount: 50000 }
];

export default function SimplifyDebtScreen({ navigation }: any) {
  const simplifiedList = useMemo(() => {
    return simplifyRawDebts(rawDebts);
  }, [rawDebts]);

  const renderItem = ({ item }: { item: RawTransaction }) => (
    <View style={styles.card}>
      <View style={styles.person}>
        <Text style={styles.name}>{item.debtor}</Text>
        <Text style={styles.role}>Người trả</Text>
      </View>
      
      <View style={styles.amountContainer}>
        <ArrowRight color={Colors.primary} size={20} />
        <Text style={styles.amount}>{item.amount.toLocaleString()}đ</Text>
      </View>

      <View style={styles.person}>
        <Text style={[styles.name, { textAlign: 'right' }]}>{item.creditor}</Text>
        <Text style={[styles.role, { textAlign: 'right' }]}>Người nhận</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack()}><ChevronLeft color="white" size={28} /></TouchableOpacity>
        <Text style={styles.headerTitle}>Rút gọn khoản nợ</Text>
        <View style={{ width: 28 }} />
      </View>
      
      {simplifiedList.length === 0 ? (
        <Text style={styles.emptyText}>Mọi người đã thanh toán xong hết!</Text>
      ) : (
        <FlatList
          data={simplifiedList}
          keyExtractor={(item, index) => `${item.debtor}-${item.creditor}-${index}`}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
        />
      )}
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
    backgroundColor: '#1e293b' 
  },
  headerTitle: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  listContainer: {
    padding: 20,
  },
  card: {
    backgroundColor: '#1e293b',
    padding: 20,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  person: { flex: 1 },
  name: { color: 'white', fontWeight: 'bold', fontSize: 15 },
  role: { color: '#64748b', fontSize: 11, marginTop: 4 },
  amountContainer: { alignItems: 'center', flex: 1 },
  amount: { color: Colors.primary, fontWeight: 'bold', fontSize: 16, marginTop: 5 },
  emptyText: {
    textAlign: 'center',
    fontSize: 16,
    color: '#64748b',
    marginTop: 40,
  },
});
