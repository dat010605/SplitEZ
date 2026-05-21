import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, StatusBar, Image, TextInput, ScrollView, Modal, ActivityIndicator, Alert } from 'react-native';
import { Colors } from '../../theme/colors';
import { QrCode, Search, Users, MessageSquarePlus, Archive, X, Key } from 'lucide-react-native';
import { useGroupStore } from '../../store/useGroupStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useInvoiceStore } from '../../store/useInvoiceStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, auth } from '../../services/firebase';
import { collection, query, where, onSnapshot, getDocs, updateDoc, doc, arrayUnion } from 'firebase/firestore';

export default function GroupListScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { groups, setGroups } = useGroupStore();
  const allInvoices = useInvoiceStore((state) => state.invoices);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('Tất cả');

  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const handleJoinGroup = async () => {
    if (!user) return;
    if (joinCode.length < 6) return;

    setJoining(true);
    setJoinError('');

    try {
      const q = query(collection(db, 'groups'), where('inviteCode', '==', joinCode));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const groupDoc = querySnapshot.docs[0];
        const groupData = groupDoc.data();
        const groupId = groupDoc.id;
        const members = groupData.members || [];

        if (members.includes(user.uid)) {
          setIsJoinModalOpen(false);
          setJoinCode('');
          navigation.navigate('Group Detail', { groupId: groupId });
          return;
        }

        await updateDoc(doc(db, 'groups', groupId), {
          members: arrayUnion(user.uid)
        });

        setIsJoinModalOpen(false);
        setJoinCode('');
        Alert.alert('Thành công', 'Bạn đã tham gia nhóm thành công!');
        navigation.navigate('Group Detail', { groupId: groupId });
      } else {
        setJoinError('Không tìm thấy nhóm nào với mã mời này.');
      }
    } catch (error) {
      console.error('Error joining group:', error);
      setJoinError('Có lỗi xảy ra khi tham gia nhóm. Vui lòng thử lại.');
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    
    const q = query(
      collection(db, 'groups'),
      where('members', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedGroups = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || new Date(),
      })) as any[];
      
      // Sort by createdAt descending locally
      fetchedGroups.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      
      setGroups(fetchedGroups);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  const tabs = ['Tất cả', 'Cá nhân', 'Nhóm'];

  // Logic lọc danh sách dựa trên tìm kiếm và tab
  const filteredGroups = useMemo(() => {
    return groups.filter(group => {
      // Lọc theo từ khóa tìm kiếm
      const matchesSearch = group.name.toLowerCase().includes(search.toLowerCase());
      
      // Lọc theo tab
      if (activeTab === 'Cá nhân') {
        return matchesSearch && group.members.length === 1;
      }
      if (activeTab === 'Nhóm') {
        return matchesSearch && group.members.length > 1;
      }
      
      return matchesSearch;
    });
  }, [groups, search, activeTab]);

  const renderGroupItem = ({ item }: any) => (
    <TouchableOpacity 
      style={styles.chatItem}
      onPress={() => navigation.navigate('Group Detail', { groupId: item.id })}
      activeOpacity={0.7}
    >
      <View style={styles.avatarContainer}>
        {item.imageUri ? (
          <Image source={{ uri: item.imageUri }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.placeholderAvatar]}>
            <Users color="white" size={24} />
          </View>
        )}
      </View>
      
      <View style={styles.chatContent}>
        <View style={styles.chatHeader}>
          <Text style={styles.chatName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.chatTime}>
            {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
          </Text>
        </View>
        
        <View style={styles.chatFooter}>
          <Text style={styles.lastMessage} numberOfLines={1}>
            Tổng chi tiêu: {
              allInvoices
                .filter(inv => inv.groupId === item.id)
                .reduce((sum, inv) => sum + inv.amount, 0)
                .toLocaleString()
            }đ
          </Text>
          {item.members.length > 1 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{item.members.length}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />
      
      {/* SPLITEZ Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>SPLITEZ</Text>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.navigate('Scan QR')}>
          <QrCode color="white" size={24} />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Search color={Colors.dark.textSecondary} size={20} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm chat"
            placeholderTextColor={Colors.dark.textSecondary}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {/* Category Tabs */}
      <View style={styles.tabContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {tabs.map((tab) => (
            <TouchableOpacity 
              key={tab} 
              style={[styles.tabItem, activeTab === tab && styles.activeTabItem]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
                {tab}
              </Text>
              {tab === 'Tất cả' && groups.length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{groups.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Chat List */}
      <FlatList
        data={filteredGroups}
        renderItem={renderGroupItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, { paddingBottom: 90 }]}
        ListEmptyComponent={() => (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>
              {search ? 'Không tìm thấy kết quả' : 'Chưa có cuộc hội thoại nào'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {search ? 'Hãy thử từ khóa khác' : 'Nhấn nút bên dưới để tạo nhóm mới'}
            </Text>
          </View>
        )}
      />

      {/* Floating Action Menu Overlay/Backdrop */}
      {isFabMenuOpen && (
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={() => setIsFabMenuOpen(false)}
        />
      )}

      {/* Floating Action Menu Options */}
      {isFabMenuOpen && (
        <View style={styles.fabMenuContainer}>
          <TouchableOpacity 
            style={styles.fabMenuItem} 
            onPress={() => {
              setIsFabMenuOpen(false);
              navigation.navigate('Create Group');
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.fabMenuLabel}>Tạo nhóm mới</Text>
            <View style={styles.fabMenuIconContainer}>
              <Users color="white" size={18} />
            </View>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.fabMenuItem} 
            onPress={() => {
              setIsFabMenuOpen(false);
              setIsJoinModalOpen(true);
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.fabMenuLabel}>Nhập mã vào nhóm</Text>
            <View style={styles.fabMenuIconContainer}>
              <Key color="white" size={18} />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Action Button */}
      <TouchableOpacity 
        style={[styles.fab, { bottom: 20, zIndex: 101 }]}
        onPress={() => setIsFabMenuOpen(!isFabMenuOpen)}
        activeOpacity={0.8}
      >
        {isFabMenuOpen ? (
          <X color="white" size={28} />
        ) : (
          <MessageSquarePlus color="white" size={28} />
        )}
      </TouchableOpacity>

      {/* Join Group Modal */}
      <Modal
        visible={isJoinModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setIsJoinModalOpen(false);
          setJoinCode('');
          setJoinError('');
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Nhập mã vào nhóm</Text>
            <Text style={styles.modalDescription}>
              Nhập mã mời gồm 6 ký tự để tham gia nhóm chia tiền.
            </Text>
            
            <TextInput
              style={styles.modalInput}
              placeholder="Ví dụ: FH8S2A"
              placeholderTextColor={Colors.dark.textSecondary}
              value={joinCode}
              onChangeText={(text) => {
                setJoinCode(text.toUpperCase());
                if (text.length > 0) setJoinError('');
              }}
              maxLength={6}
              autoCapitalize="characters"
              autoCorrect={false}
            />

            {joinError ? <Text style={styles.modalErrorText}>{joinError}</Text> : null}

            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonCancel]} 
                onPress={() => {
                  setIsJoinModalOpen(false);
                  setJoinCode('');
                  setJoinError('');
                }}
                disabled={joining}
              >
                <Text style={styles.modalButtonTextCancel}>Hủy</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.modalButton, styles.modalButtonSubmit, (joining || joinCode.length < 6) && { opacity: 0.5 }]} 
                onPress={handleJoinGroup}
                disabled={joining || joinCode.length < 6}
              >
                {joining ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text style={styles.modalButtonTextSubmit}>Tham gia</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.dark.surface,
  },
  headerIcon: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: 'white',
    flex: 1,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.dark.surface,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dark.background,
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 40,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: 'white',
    fontSize: 16,
  },
  tabContainer: {
    backgroundColor: Colors.dark.surface,
    paddingTop: 8,
  },
  tabScroll: {
    paddingHorizontal: 16,
    gap: 30, // Tăng khoảng cách giữa các tab
  },
  tabItem: {
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeTabItem: {
    borderBottomWidth: 3,
    borderBottomColor: Colors.primary,
  },
  tabText: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontWeight: 'bold',
  },
  activeTabText: {
    color: Colors.primary,
  },
  tabBadge: {
    backgroundColor: Colors.dark.textSecondary,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tabBadgeText: {
    color: Colors.dark.surface,
    fontSize: 11,
    fontWeight: 'bold',
  },
  listContent: {
    flexGrow: 1,
  },
  chatItem: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  avatarContainer: {
    marginRight: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  placeholderAvatar: {
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatContent: {
    flex: 1,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.dark.border,
    paddingBottom: 10,
    justifyContent: 'center',
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
    flex: 1,
  },
  chatTime: {
    fontSize: 13,
    color: Colors.dark.textSecondary,
  },
  chatFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 15,
    color: Colors.dark.textSecondary,
    flex: 1,
  },
  badge: {
    backgroundColor: Colors.dark.textSecondary,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
  },
  badgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  archiveItem: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  archiveIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.dark.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  archiveContent: {
    flex: 1,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.dark.border,
    paddingBottom: 12,
  },
  archiveTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 2,
  },
  archiveSubtitle: {
    fontSize: 14,
    color: Colors.dark.textSecondary,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  emptySubtitle: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    zIndex: 90,
  },
  fabMenuContainer: {
    position: 'absolute',
    right: 20,
    bottom: 90,
    alignItems: 'flex-end',
    gap: 12,
    zIndex: 100,
  },
  fabMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dark.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  fabMenuLabel: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
    marginRight: 8,
  },
  fabMenuIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '85%',
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  modalTitle: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalDescription: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  modalInput: {
    width: '100%',
    backgroundColor: Colors.dark.background,
    borderRadius: 8,
    borderColor: Colors.dark.border,
    borderWidth: 1,
    color: 'white',
    fontSize: 18,
    textAlign: 'center',
    paddingVertical: 12,
    fontWeight: 'bold',
    letterSpacing: 2,
    marginBottom: 16,
  },
  modalErrorText: {
    color: '#ef4444',
    fontSize: 13,
    marginBottom: 16,
    textAlign: 'center',
  },
  modalButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalButtonCancel: {
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  modalButtonSubmit: {
    backgroundColor: Colors.primary,
  },
  modalButtonTextCancel: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontWeight: 'bold',
  },
  modalButtonTextSubmit: {
    color: 'white',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
