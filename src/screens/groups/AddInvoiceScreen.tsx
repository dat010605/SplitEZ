import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../theme/colors';
import { ChevronLeft, Receipt, DollarSign, Save, Camera, Image as ImageIcon, X, Check } from 'lucide-react-native';
import { auth, db } from '../../services/firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc, updateDoc } from 'firebase/firestore';
import { useInvoiceStore } from '../../store/useInvoiceStore';
import * as ImagePicker from 'expo-image-picker';
import { sendPushNotification } from '../../services/notifications';

interface Member {
  id: string;
  name: string;
}

interface InvoiceItem {
  id: string;
  name: string;
  price: number;
  sharedBy: string[];
}

export default function AddInvoiceScreen({ route, navigation }: any) {
  const { groupId, invoiceId } = route.params;
  const user = auth.currentUser;
  const addInvoiceLocal = useInvoiceStore(state => state.addInvoice);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [base64Image, setBase64Image] = useState<string | null>(null);
  
  const [groupMembers, setGroupMembers] = useState<Member[]>([]);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [paidBy, setPaidBy] = useState<string>(user?.uid || '');
  const [selectedShares, setSelectedShares] = useState<string[]>([]);

  useEffect(() => {
    fetchMembers();
    if (invoiceId) {
      fetchInvoiceData();
    }
  }, [invoiceId]);

  const fetchInvoiceData = async () => {
    try {
      const invSnap = await getDoc(doc(db, 'groups', groupId, 'invoices', invoiceId));
      if (invSnap.exists()) {
        const data = invSnap.data();
        setTitle(data.title || '');
        setAmount(data.amount ? data.amount.toString() : '');
        if (data.paidBy) setPaidBy(data.paidBy);
        setItems(data.items || []);
        setSelectedShares(data.sharedBy || []);
        if (data.imageUrl) {
          setImageUri(data.imageUrl);
        }
      }
    } catch (error) {
      console.error('Error fetching invoice:', error);
    }
  };

  const fetchMembers = async () => {
    try {
      const groupSnap = await getDoc(doc(db, 'groups', groupId));
      if (groupSnap.exists()) {
        const memberIds = groupSnap.data().members || [];
        const membersData: Member[] = [];
        for (const mId of memberIds) {
          if (mId === auth.currentUser?.uid) {
            membersData.push({ id: mId, name: 'Bạn' });
          } else {
            const userSnap = await getDoc(doc(db, 'users', mId));
            if (userSnap.exists()) {
              const uData = userSnap.data();
              membersData.push({ 
                id: mId, 
                name: uData.displayName || uData.name || 'Thành viên' 
              });
            } else {
              membersData.push({ id: mId, name: 'Thành viên' });
            }
          }
        }
        setGroupMembers(membersData);
        if (!invoiceId) {
          setSelectedShares(memberIds);
        }
      }
    } catch (error) { console.error(error); }
  };

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.5,
      base64: true,
      exif: false,
    });
    if (!result.canceled) {
      const uri = result.assets[0].uri;
      const base64 = result.assets[0].base64 || null;
      setImageUri(uri);
      setBase64Image(base64);
    }
  };

  const takePhoto = async () => {
    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.5,
      base64: true,
      exif: false,
    });
    if (!result.canceled) {
      const uri = result.assets[0].uri;
      const base64 = result.assets[0].base64 || null;
      setImageUri(uri);
      setBase64Image(base64);
    }
  };

  // Quét hóa đơn đã được loại bỏ theo yêu cầu

  const toggleMemberForItem = (itemId: string, memberId: string) => {
    setItems(items.map(item => {
      if (item.id === itemId) {
        const isShared = item.sharedBy.includes(memberId);
        return { ...item, sharedBy: isShared ? item.sharedBy.filter(id => id !== memberId) : [...item.sharedBy, memberId] };
      }
      return item;
    }));
  };

  const handleSave = async () => {
    if (!title || !amount) {
      Alert.alert('Lỗi', 'Vui lòng nhập đủ thông tin');
      return;
    }
    if (items.length === 0 && selectedShares.length === 0) {
      Alert.alert('Lỗi', 'Vui lòng chọn ít nhất một người chia tiền');
      return;
    }
    setLoading(true);
    try {
      let finalImageUrl = imageUri;
      if (base64Image) {
        finalImageUrl = `data:image/jpeg;base64,${base64Image}`;
      } else if (!imageUri || (!imageUri.startsWith('data:') && !imageUri.startsWith('http'))) {
        finalImageUrl = null;
      }

      const invoiceData = {
        title,
        amount: parseFloat(amount),
        paidBy: paidBy,
        items: items,
        sharedBy: items.length === 0 ? selectedShares : [],
        imageUrl: finalImageUrl,
      };

      if (invoiceId) {
        await updateDoc(doc(db, 'groups', groupId, 'invoices', invoiceId), invoiceData);
      } else {
        await addDoc(collection(db, 'groups', groupId, 'invoices'), {
          groupId,
          ...invoiceData,
          createdAt: serverTimestamp(),
        });
      }
      
      // Gửi thông báo cho các thành viên khác trong nhóm (chỉ khi tạo mới)
      if (!invoiceId) {
        try {
        const groupSnap = await getDoc(doc(db, 'groups', groupId));
        if (groupSnap.exists()) {
          const groupData = groupSnap.data();
          const memberIds = groupData.members || [];
          const groupName = groupData.name || 'Nhóm';
          
          for (const mId of memberIds) {
            if (mId !== user?.uid) {
              // 1. Lưu thông báo vào database Firestore để hiển thị trong app
              try {
                await addDoc(collection(db, 'notifications'), {
                  userId: mId,
                  title: `🧾 Hóa đơn mới: ${groupName}`,
                  body: `Một hóa đơn mới "${title}" trị giá ${parseFloat(amount).toLocaleString()}đ vừa được thêm vào nhóm.`,
                  type: 'NEW_INVOICE',
                  isRead: false,
                  dataPayload: { groupId },
                  createdAt: serverTimestamp(),
                });
              } catch (dbErr) {
                console.log('Lỗi lưu thông báo vào DB:', dbErr);
              }

              // 2. Gửi Push Notification (nếu có pushToken)
              const userSnap = await getDoc(doc(db, 'users', mId));
              if (userSnap.exists()) {
                const userData = userSnap.data();
                const pushToken = userData.pushToken;
                const notificationsEnabled = userData.notificationsEnabled !== false;
                
                if (pushToken && notificationsEnabled) {
                  console.log(`Đang gửi push notification tới token: ${pushToken}`);
                  await sendPushNotification(
                    pushToken,
                    `🧾 Hóa đơn mới: ${groupName}`,
                    `Một hóa đơn mới "${title}" trị giá ${parseFloat(amount).toLocaleString()}đ vừa được thêm vào nhóm.`,
                    { groupId }
                  );
                } else {
                  console.log(`Không gửi push cho ${mId}: token=${!!pushToken}, enabled=${notificationsEnabled}`);
                }
              }
            }
          }
        }
      } catch (err) {
        console.log('Lỗi gửi thông báo:', err);
      }
    }

      navigation.goBack();
    } catch (error: any) { 
      console.error('Lỗi khi lưu hóa đơn:', error);
      Alert.alert('Lỗi', `Không thể lưu: ${error?.message || error}`); 
    }
    finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}><ChevronLeft color="white" size={28} /></TouchableOpacity>
        <Text style={styles.headerTitle}>Chia tiền chi tiết</Text>
        <View style={{ width: 28 }} />
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
        {!imageUri ? (
          <View style={styles.pickerContainer}>
            <TouchableOpacity style={styles.pickerButton} onPress={takePhoto}>
              <Camera color={Colors.primary} size={30} />
              <Text style={styles.pickerText}>Chụp ảnh</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.pickerButton, { marginLeft: 10 }]} onPress={pickImage}>
              <ImageIcon color={Colors.primary} size={30} />
              <Text style={styles.pickerText}>Chọn ảnh</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.previewBox}>
            <Image source={{ uri: imageUri }} style={styles.image} />
            <TouchableOpacity style={styles.removeImg} onPress={() => {setImageUri(null); setItems([]);}}><X color="white" size={20} /></TouchableOpacity>
          </View>
        )}

        <View style={styles.form}>
          <Text style={styles.label}>Tên hóa đơn</Text>
          <View style={styles.inputWrap}>
            <Receipt color="#64748b" size={20} style={{marginRight: 10}} />
            <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Vd: Ăn lẩu..." placeholderTextColor="#475569" />
          </View>

          {items.map((item) => (
            // @ts-ignore - React 19 type issue with View key
            <View key={item.id} style={styles.itemCard}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={[styles.itemName, {flex: 1, marginRight: 10}]} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.itemPrice}>{item.price.toLocaleString()}đ</Text>
              </View>
              <View style={styles.memberList}>
                {groupMembers.map(m => (
                  <TouchableOpacity key={m.id} style={[styles.chip, item.sharedBy.includes(m.id) && styles.chipActive]} onPress={() => toggleMemberForItem(item.id, m.id)}>
                    <Text style={[styles.chipText, item.sharedBy.includes(m.id) && {color: 'white'}]}>{(m.name || 'Thành viên').split(' ').pop()}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          <Text style={styles.label}>Tổng tiền (đ)</Text>
          <View style={styles.inputWrap}>
            <DollarSign color="#64748b" size={20} style={{marginRight: 10}} />
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" />
          </View>

          <Text style={styles.label}>Người thanh toán</Text>
          <View style={styles.memberList}>
            {groupMembers.map(m => {
              const isSelected = paidBy === m.id;
              return (
                <TouchableOpacity 
                  key={m.id} 
                  style={[styles.payChip, isSelected && styles.payChipActive]} 
                  onPress={() => setPaidBy(m.id)}
                >
                  <Text style={[styles.chipText, isSelected && {color: 'white', fontWeight: 'bold'}]}>
                    {(m.name || 'Thành viên').split(' ').pop()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {items.length === 0 && (
            <>
              <Text style={styles.label}>Người chia tiền ({selectedShares.length}/{groupMembers.length})</Text>
              <View style={styles.memberList}>
                {groupMembers.map(m => {
                  const isActive = selectedShares.includes(m.id);
                  return (
                    <TouchableOpacity 
                      key={m.id} 
                      style={[styles.chip, isActive && styles.chipActive]} 
                      onPress={() => {
                        if (isActive) {
                          setSelectedShares(prev => prev.filter(id => id !== m.id));
                        } else {
                          setSelectedShares(prev => [...prev, m.id]);
                        }
                      }}
                    >
                      <Text style={[styles.chipText, isActive && {color: 'white', fontWeight: 'bold'}]}>
                        {(m.name || 'Thành viên').split(' ').pop()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={loading}>
            <Text style={styles.saveBtnText}>Lưu & Tính Nợ</Text>
            <Save color="white" size={20} />
          </TouchableOpacity>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: '#1e293b' },
  headerTitle: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  scrollContent: { padding: 20 },
  pickerContainer: { flexDirection: 'row', marginBottom: 20 },
  pickerButton: { flex: 1, height: 100, borderStyle: 'dashed', borderWidth: 1, borderColor: '#334155', borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1e293b' },
  pickerText: { color: '#94a3b8', marginTop: 8, fontSize: 12 },
  previewBox: { height: 200, borderRadius: 12, overflow: 'hidden', marginBottom: 20 },
  image: { width: '100%', height: '100%' },
  removeImg: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 20, padding: 5 },
  ocrBtn: { position: 'absolute', bottom: 15, alignSelf: 'center', backgroundColor: Colors.primary, paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20 },
  ocrBtnText: { color: 'white', fontWeight: 'bold' },
  form: { gap: 15 },
  label: { color: '#94a3b8', fontSize: 14, fontWeight: 'bold' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', paddingHorizontal: 15, borderRadius: 12, height: 50 },
  input: { flex: 1, color: 'white' },
  itemCard: { backgroundColor: '#1e293b', padding: 15, borderRadius: 12, borderLeftWidth: 4, borderLeftColor: Colors.primary },
  itemName: { color: 'white', fontWeight: 'bold' },
  itemPrice: { color: Colors.primary, fontWeight: 'bold' },
  memberList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5, marginBottom: 10 },
  chip: { backgroundColor: '#0f172a', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15, borderWidth: 1, borderColor: '#334155' },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  payChip: { backgroundColor: '#0f172a', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15, borderWidth: 1, borderColor: '#334155' },
  payChipActive: { backgroundColor: Colors.success, borderColor: Colors.success },
  chipText: { color: '#94a3b8', fontSize: 12 },
  saveBtn: { backgroundColor: Colors.primary, height: 55, borderRadius: 15, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 10 },
  saveBtnText: { color: 'white', fontSize: 16, fontWeight: 'bold' }
});