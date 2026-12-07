import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { BellRing, LogOut, Plus } from 'lucide-react-native';
import AddNote, { EditableNote } from './AddNote';
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  updateDoc,
} from '@react-native-firebase/firestore';
import { useAuth } from './context/AuthContext';
import { setupNotificationListeners } from './services/notificationService';
import { filterUpcomingReminders } from './services/reminderUtils';

const formatReminder = (ms: number) => new Date(ms).toLocaleString();

interface NoteCardProps {
  item: EditableNote;
  onEdit: (note: EditableNote) => void;
  onConfirmDelete: (id: string) => void;
}

const NoteCard = ({ item, onEdit, onConfirmDelete }: NoteCardProps) => (
  <TouchableOpacity
    onPress={() => onEdit(item)}
    onLongPress={() => onConfirmDelete(item.id)}
    style={[styles.card, { backgroundColor: item.color }]}
  >
    <Text style={styles.cardTitle}>{item.title}</Text>
    <Text style={styles.cardDescription}>{item.description}</Text>
    {typeof item.reminderTime === 'number' && (
      <View style={styles.reminderBadge}>
        <BellRing size={12} color="rgba(0,0,0,0.6)" />
        <Text style={styles.reminderBadgeText}>
          {item.reminderSent ? 'Sent: ' : ''}
          {formatReminder(item.reminderTime)}
        </Text>
      </View>
    )}
  </TouchableOpacity>
);

interface RemindersHeaderProps {
  reminders: EditableNote[];
  onEdit: (note: EditableNote) => void;
  onSnooze: (id: string) => void;
  onDismiss: (id: string) => void;
}

const RemindersHeader = ({
  reminders,
  onEdit,
  onSnooze,
  onDismiss,
}: RemindersHeaderProps) => {
  if (reminders.length === 0) {
    return null;
  }
  return (
    <View style={styles.remindersSection}>
      <Text style={styles.remindersTitle}>Upcoming reminders</Text>
      {reminders.map(item => (
        <View key={item.id} style={styles.reminderRow}>
          <BellRing size={16} color="#b45309" />
          <TouchableOpacity
            style={styles.reminderInfo}
            onPress={() => onEdit(item)}
          >
            <Text style={styles.reminderNoteTitle} numberOfLines={1}>
              {item.title || 'Untitled note'}
            </Text>
            <Text style={styles.reminderTime}>
              {formatReminder(item.reminderTime as number)}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.reminderAction}
            onPress={() => onSnooze(item.id)}
          >
            <Text style={styles.reminderActionText}>Snooze 5m</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.reminderAction}
            onPress={() => onDismiss(item.id)}
          >
            <Text style={[styles.reminderActionText, styles.dismissText]}>
              Dismiss
            </Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
};

const NoteScreen = () => {
  const safeAreaInsets = useSafeAreaInsets();
  const [notes, setNotes] = useState<EditableNote[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingNote, setEditingNote] = useState<EditableNote | null>(null);
  const { user, profile, logout } = useAuth();

  useEffect(() => {
    if (!user) return;

    const db = getFirestore();

    const unsubscribe = onSnapshot(
      collection(db, 'notes', user.uid, 'userNotes'),
      querySnapshot => {
        const notesData: EditableNote[] = querySnapshot.docs.map(d => ({
          id: d.id,
          title: d.data().title,
          description: d.data().description,
          color: d.data().color,
          userId: d.data().userId,
          reminderTime: d.data().reminderTime ?? null,
          reminderSent: d.data().reminderSent ?? false,
        }));

        setNotes(notesData);
      },
      error => {
        console.error('Error fetching notes:', error);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const closeEditor = useCallback(() => {
    setIsAdding(false);
    setEditingNote(null);
  }, []);

  const handleDeleteNote = useCallback(
    async (id: string, onDeleted?: () => void) => {
      if (!user || !id) {
        return;
      }

      try {
        const db = getFirestore();
        const noteDocRef = doc(db, 'notes', user.uid, 'userNotes', id);
        await deleteDoc(noteDocRef);
        onDeleted?.();
        Alert.alert('Delete note successfully');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        Alert.alert('Failed to delete note', message);
      }
    },
    [user],
  );

  const confirmDeleteNote = useCallback(
    (id: string, onDeleted?: () => void) => {
      Alert.alert('Delete note', 'Are you sure you want to delete this note?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => handleDeleteNote(id, onDeleted),
        },
      ]);
    },
    [handleDeleteNote],
  );

  const handleSnooze = useCallback(
    async (id: string) => {
      if (!user) return;
      try {
        const db = getFirestore();
        await updateDoc(doc(db, 'notes', user.uid, 'userNotes', id), {
          reminderTime: Date.now() + 5 * 60 * 1000,
          reminderSent: false,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        Alert.alert('Failed to snooze reminder', message);
      }
    },
    [user],
  );

  const handleClearReminder = useCallback(
    async (id: string) => {
      if (!user) return;
      try {
        const db = getFirestore();
        await updateDoc(doc(db, 'notes', user.uid, 'userNotes', id), {
          reminderTime: null,
          reminderSent: false,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        Alert.alert('Failed to clear reminder', message);
      }
    },
    [user],
  );

  useEffect(() => {
    if (!user) return;

    const unsubscribe = setupNotificationListeners(reminder => {
      Alert.alert('Reminder Due', reminder.title, [
        {
          text: 'Dismiss',
          style: 'destructive',
          onPress: () => handleClearReminder(reminder.noteId),
        },
        {
          text: 'Snooze 5m',
          onPress: () => handleSnooze(reminder.noteId),
        },
        {
          text: 'Close',
          style: 'cancel',
        },
      ]);
    });

    return unsubscribe;
  }, [user, handleClearReminder, handleSnooze]);

  const handleLogout = () => {
    Alert.alert('Log out', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const upcomingReminders = filterUpcomingReminders(notes);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>My Notes</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {profile?.name} · {profile?.email}
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleLogout}
          style={styles.logoutButton}
          accessibilityLabel="Log out"
        >
          <LogOut size={20} color="#b91c1c" />
        </TouchableOpacity>
      </View>
      <FlashList
        data={notes}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <NoteCard
            item={item}
            onEdit={setEditingNote}
            onConfirmDelete={confirmDeleteNote}
          />
        )}
        numColumns={2}
        masonry
        ListHeaderComponent={
          <RemindersHeader
            reminders={upcomingReminders}
            onEdit={setEditingNote}
            onSnooze={handleSnooze}
            onDismiss={handleClearReminder}
          />
        }
        contentContainerStyle={styles.listContent}
      />
      <TouchableOpacity
        onPress={() => {
          setEditingNote(null);
          setIsAdding(true);
        }}
        style={[styles.fab, { bottom: Math.max(safeAreaInsets.bottom, 16) }]}
      >
        <Plus size={35} color={'#fff'} />
      </TouchableOpacity>

      <Modal
        visible={isAdding || editingNote !== null}
        animationType="slide"
        onRequestClose={closeEditor}
      >
        <AddNote
          existingNote={editingNote}
          onCancel={closeEditor}
          onDelete={id => confirmDeleteNote(id, closeEditor)}
          uid={user?.uid ?? ''}
        />
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111',
  },
  headerSubtitle: {
    fontSize: 13,
    color: 'rgba(0,0,0,0.55)',
  },
  logoutButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  remindersSection: {
    marginHorizontal: 15,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fffbeb',
    gap: 8,
  },
  remindersTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400e',
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reminderInfo: {
    flex: 1,
  },
  reminderNoteTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111',
  },
  reminderTime: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.55)',
  },
  reminderAction: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  reminderActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1d4ed8',
  },
  dismissText: {
    color: '#b91c1c',
  },
  listContent: {
    paddingHorizontal: 15,
    paddingBottom: 100,
  },
  card: {
    minHeight: 100,
    margin: 10,
    gap: 5,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  cardTitle: {
    textAlign: 'center',
    alignSelf: 'center',
    fontWeight: '600',
    fontSize: 17,
  },
  cardDescription: {
    textAlign: 'center',
    fontWeight: '400',
    color: 'rgba(0,0,0,0.55)',
    lineHeight: 18,
  },
  reminderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 4,
  },
  reminderBadgeText: {
    fontSize: 11,
    color: 'rgba(0,0,0,0.6)',
  },
  fab: {
    position: 'absolute',
    height: 60,
    width: 60,
    backgroundColor: 'rgb(245, 123, 123)',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 30,
  },
});

export default NoteScreen;
