import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check } from 'lucide-react-native';
import {
  addDoc,
  collection,
  getFirestore,
} from '@react-native-firebase/firestore';
import {
  displayNotification,
  requestNotificationPermission,
} from './services/notificationService';
import { getMessaging } from '@react-native-firebase/messaging';

export const NOTE_COLORS = [
  '#B8F2C2',
  '#C2C9FA',
  '#A5E9E8',
  '#F5B7C5',
  '#F9EFB5',
  '#E9B2F1',
];

const ACCENT = 'rgb(245, 123, 123)';

export interface NoteDraft {
  title: string;
  description: string;
  color: string;
}

interface AddNoteProps {
  initialColor?: string;
  onCancel: () => void;
  uid: string;
}

const AddNote = ({ initialColor = NOTE_COLORS[0], onCancel, uid }: AddNoteProps) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(initialColor);

  const canSave = title.trim().length > 0 || description.trim().length > 0;

  const sendNotification = async (noteTitle: string, noteBody: string) => {
    const hasPermission = await requestNotificationPermission();
    if (!hasPermission) return;

    displayNotification(
      noteTitle || 'New Note Added',
      noteBody || 'Your note has been saved.',
    );
  };

  const handleSave = async () => {
    if (!canSave || !uid) {
      return;
    }

    try {
      const db = getFirestore();
      await addDoc(collection(db, 'notes', uid, 'userNotes'), {
        title: title.trim(),
        description: description.trim(),
        color: color,
      });
      await sendNotification(title.trim(), description.trim());
      Alert.alert('Add note successfully');
      onCancel();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      Alert.alert('Failed to add note', message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={onCancel}
            accessibilityLabel="Close"
          >
            <ArrowLeft size={22} color="#111" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>New Note</Text>

          <TouchableOpacity
            style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={!canSave}
            accessibilityLabel="Save note"
          >
            <Check size={18} color="#fff" />
            <Text style={styles.saveText}>Save</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, { backgroundColor: color }]}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Title"
              placeholderTextColor="rgba(0,0,0,0.35)"
              style={styles.titleInput}
              maxLength={80}
              returnKeyType="next"
            />
            <View style={styles.divider} />
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Start writing…"
              placeholderTextColor="rgba(0,0,0,0.35)"
              style={styles.descriptionInput}
              multiline
              textAlignVertical="top"
              scrollEnabled={false}
            />
          </View>

          <View style={styles.colorSection}>
            <Text style={styles.colorLabel}>Color</Text>
            <View style={styles.swatchRow}>
              {NOTE_COLORS.map(item => {
                const selected = item === color;

                return (
                  <TouchableOpacity
                    key={item}
                    onPress={() => setColor(item)}
                    style={[
                      styles.swatch,
                      { backgroundColor: item },
                      selected && styles.swatchSelected,
                    ]}
                    accessibilityLabel={`Select color ${item}`}
                  >
                    {selected && <Check size={16} color="#111" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F4F4F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: '#111',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: ACCENT,
  },
  saveButtonDisabled: {
    opacity: 0.4,
  },
  saveText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  content: {
    flexGrow: 1,
    padding: 16,
    gap: 20,
  },
  card: {
    flex: 1,
    minHeight: 300,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  titleInput: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111',
    padding: 0,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  descriptionInput: {
    flex: 1,
    minHeight: 180,
    fontSize: 16,
    lineHeight: 22,
    color: 'rgba(0,0,0,0.75)',
    padding: 0,
  },
  colorSection: {
    gap: 10,
  },
  colorLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(0,0,0,0.55)',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchSelected: {
    borderColor: '#111',
  },
});

export default AddNote;
