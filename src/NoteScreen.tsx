import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Modal, StyleSheet, Text, TouchableOpacity } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Plus } from 'lucide-react-native';
import AddNote, { NoteDraft } from './AddNote';
import { getAuth, signInAnonymously } from '@react-native-firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
} from '@react-native-firebase/firestore';
import { useAuth } from './context/AuthContext';

interface Note extends NoteDraft {
  id: string;
}


const NoteScreen = () => {
  const safeAreaInsets = useSafeAreaInsets();
  const [notes, setNotes] = useState<Note[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const {user} = useAuth();



  useEffect(() => {
    if (!user) return;

    const db = getFirestore();

    const unsubscribe = onSnapshot(
      collection(db, 'notes', user.uid, 'userNotes'),
      querySnapshot => {
        const notesData = querySnapshot.docs.map(doc => ({
          id: doc.id,
          title: doc.data().title,
          description: doc.data().description,
          color: doc.data().color,
        }));

        setNotes(notesData);
      },
      error => {
        console.error('Error fetching notes:', error);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const handleDeleteNote = async (id: string) => {
    if (!user) {
      return;
    }
    if (!id) {
      Alert.alert('Please enter choose note to delete');
      return;
    }

    try {
      const db = getFirestore();
      const noteDocRef = doc(db, 'notes', user.uid, 'userNotes', id);
      await deleteDoc(noteDocRef).then(() => {
        Alert.alert('Delete note successfullly');
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      Alert.alert('Failed to delete note', message);
    }
  };

  const NoteCard = ({ item }: { item: Note }) => {
  return (
    <TouchableOpacity onPress={() => handleDeleteNote(item.id)} style={[styles.card, { backgroundColor: item.color }]}>
      <Text style={styles.cardTitle}>{item.title}</Text>
      <Text style={styles.cardDescription}>{item.description}</Text>
    </TouchableOpacity>
  );
};
  return (
    <SafeAreaView style={styles.container}>
      <FlashList
        data={notes}
        keyExtractor={item => item.id}
        renderItem={({ item }) => <NoteCard item={item} />}
        numColumns={2}
        masonry
        contentContainerStyle={styles.listContent}
      />
      <TouchableOpacity
        onPress={() => setIsAdding(true)}
        style={[styles.fab, { bottom: Math.max(safeAreaInsets.bottom, 16) }]}
      >
        <Plus size={35} color={'#fff'} />
      </TouchableOpacity>

      <Modal
        visible={isAdding}
        animationType="slide"
        onRequestClose={() => setIsAdding(false)}
      >
        <AddNote onCancel={() => setIsAdding(false)} uid={user?.uid ?? ''}/>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
