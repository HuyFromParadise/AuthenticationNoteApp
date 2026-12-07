import React, { useEffect, useRef, useState } from 'react';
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
import { ArrowLeft, BellRing, Check, Trash2 } from 'lucide-react-native';
import {
  addDoc,
  collection,
  doc,
  getFirestore,
  serverTimestamp,
  updateDoc,
} from '@react-native-firebase/firestore';
import { requestNotificationPermission } from './services/notificationService';
import {
  computeNextReminderPayload,
  ReminderMode,
} from './services/reminderUtils';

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

export interface EditableNote extends NoteDraft {
  id: string;
  userId?: string;
  reminderTime?: number | null;
  reminderSent?: boolean;
}

const PRESET_OPTIONS: { label: string; minutes: number }[] = [
  { label: '1 min', minutes: 1 },
  { label: '5 min', minutes: 5 },
  { label: '15 min', minutes: 15 },
  { label: '1 hour', minutes: 60 },
  { label: '1 day', minutes: 60 * 24 },
];

interface AddNoteProps {
  initialColor?: string;
  existingNote?: EditableNote | null;
  onCancel: () => void;
  onDelete?: (id: string) => void;
  uid: string;
}

const AddNote = ({
  initialColor = NOTE_COLORS[0],
  existingNote = null,
  onCancel,
  onDelete,
  uid,
}: AddNoteProps) => {
  const hasExistingReminder = typeof existingNote?.reminderTime === 'number';

  const [title, setTitle] = useState(existingNote?.title ?? '');
  const [description, setDescription] = useState(
    existingNote?.description ?? '',
  );
  const [color, setColor] = useState(existingNote?.color ?? initialColor);
  const [reminderMode, setReminderMode] = useState<ReminderMode>(
    hasExistingReminder ? 'keep' : 'none',
  );
  const [presetMinutes, setPresetMinutes] = useState<number | null>(null);
  const [customMinutesText, setCustomMinutesText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    const hasRem = typeof existingNote?.reminderTime === 'number';
    setTitle(existingNote?.title ?? '');
    setDescription(existingNote?.description ?? '');
    setColor(existingNote?.color ?? initialColor);
    setReminderMode(hasRem ? 'keep' : 'none');
    setPresetMinutes(null);
    setCustomMinutesText('');
  }, [existingNote, initialColor]);

  const canSave = title.trim().length > 0 || description.trim().length > 0;

  const previewPayload = computeNextReminderPayload(reminderMode, {
    existingReminderTime: existingNote?.reminderTime,
    existingReminderSent: existingNote?.reminderSent,
    presetMinutes,
    customMinutesText,
  });

  const handleSave = async () => {
    if (!canSave || !uid || savingRef.current) {
      return;
    }

    const nextReminder = computeNextReminderPayload(reminderMode, {
      existingReminderTime: existingNote?.reminderTime,
      existingReminderSent: existingNote?.reminderSent,
      presetMinutes,
      customMinutesText,
    });

    if (nextReminder.error) {
      Alert.alert('Invalid reminder', nextReminder.error);
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      await requestNotificationPermission();
      const db = getFirestore();

      if (existingNote) {
        const updatePayload: Record<string, unknown> = {
          title: title.trim(),
          description: description.trim(),
          color,
          updatedAt: serverTimestamp(),
        };
        if (reminderMode !== 'keep') {
          updatePayload.reminderTime = nextReminder.reminderTime;
          updatePayload.reminderSent = nextReminder.reminderSent;
        }
        await updateDoc(
          doc(db, 'notes', uid, 'userNotes', existingNote.id),
          updatePayload,
        );
        Alert.alert('Note updated successfully');
      } else {
        await addDoc(collection(db, 'notes', uid, 'userNotes'), {
          title: title.trim(),
          description: description.trim(),
          color,
          userId: uid,
          reminderTime: nextReminder.reminderTime,
          reminderSent: false,
          createdAt: serverTimestamp(),
        });
        Alert.alert('Add note successfully');
      }
      onCancel();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      Alert.alert(
        existingNote ? 'Failed to update note' : 'Failed to add note',
        message,
      );
    } finally {
      savingRef.current = false;
      setIsSaving(false);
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

          <Text style={styles.headerTitle}>
            {existingNote ? 'Note Details' : 'New Note'}
          </Text>

          <View style={styles.headerActions}>
            {existingNote && onDelete && (
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => onDelete(existingNote.id)}
                accessibilityLabel="Delete note"
              >
                <Trash2 size={18} color="#b91c1c" />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.saveButton,
                (!canSave || isSaving) && styles.saveButtonDisabled,
              ]}
              onPress={handleSave}
              disabled={!canSave || isSaving}
              accessibilityLabel="Save note"
            >
              <Check size={18} color="#fff" />
              <Text style={styles.saveText}>Save</Text>
            </TouchableOpacity>
          </View>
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

          <View style={styles.colorSection}>
            <View style={styles.reminderHeader}>
              <BellRing size={16} color="rgba(0,0,0,0.55)" />
              <Text style={styles.colorLabel}>Reminder</Text>
            </View>
            <View style={styles.swatchRow}>
              {hasExistingReminder && (
                <TouchableOpacity
                  onPress={() => setReminderMode('keep')}
                  style={[
                    styles.reminderChip,
                    reminderMode === 'keep' && styles.reminderChipSelected,
                  ]}
                  accessibilityLabel="Set reminder Keep current"
                >
                  <Text
                    style={[
                      styles.reminderChipText,
                      reminderMode === 'keep' && styles.reminderChipTextSelected,
                    ]}
                  >
                    Keep current
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={() => {
                  setReminderMode('none');
                  setPresetMinutes(null);
                }}
                style={[
                  styles.reminderChip,
                  reminderMode === 'none' && styles.reminderChipSelected,
                ]}
                accessibilityLabel="Set reminder None"
              >
                <Text
                  style={[
                    styles.reminderChipText,
                    reminderMode === 'none' && styles.reminderChipTextSelected,
                  ]}
                >
                  None
                </Text>
              </TouchableOpacity>

              {PRESET_OPTIONS.map(option => {
                const selected =
                  reminderMode === 'preset' && presetMinutes === option.minutes;

                return (
                  <TouchableOpacity
                    key={option.label}
                    onPress={() => {
                      setReminderMode('preset');
                      setPresetMinutes(option.minutes);
                    }}
                    style={[
                      styles.reminderChip,
                      selected && styles.reminderChipSelected,
                    ]}
                    accessibilityLabel={`Set reminder ${option.label}`}
                  >
                    <Text
                      style={[
                        styles.reminderChipText,
                        selected && styles.reminderChipTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                onPress={() => setReminderMode('custom')}
                style={[
                  styles.reminderChip,
                  reminderMode === 'custom' && styles.reminderChipSelected,
                ]}
                accessibilityLabel="Set reminder Custom"
              >
                <Text
                  style={[
                    styles.reminderChipText,
                    reminderMode === 'custom' && styles.reminderChipTextSelected,
                  ]}
                >
                  Custom
                </Text>
              </TouchableOpacity>
            </View>

            {reminderMode === 'custom' && (
              <TextInput
                value={customMinutesText}
                onChangeText={setCustomMinutesText}
                placeholder="Minutes from now (e.g. 2)"
                placeholderTextColor="rgba(0,0,0,0.35)"
                keyboardType="numeric"
                style={styles.customInput}
                accessibilityLabel="Custom reminder minutes"
              />
            )}

            {!previewPayload.error &&
              typeof previewPayload.reminderTime === 'number' && (
                <Text style={styles.reminderPreview}>
                  {previewPayload.reminderSent
                    ? 'Reminder sent at '
                    : 'Reminds at '}
                  {new Date(previewPayload.reminderTime).toLocaleString()}
                </Text>
              )}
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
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
  reminderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reminderChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F4F4F5',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  reminderChipSelected: {
    borderColor: '#111',
    backgroundColor: '#fff',
  },
  reminderChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(0,0,0,0.55)',
  },
  reminderChipTextSelected: {
    color: '#111',
  },
  customInput: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F4F4F5',
    fontSize: 14,
    color: '#111',
  },
  reminderPreview: {
    fontSize: 13,
    color: 'rgba(0,0,0,0.55)',
  },
});

export default AddNote;
