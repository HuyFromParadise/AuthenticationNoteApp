/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: any) =>
      ReactActual.createElement(View, null, children),
    SafeAreaView: ({ children }: any) =>
      ReactActual.createElement(View, null, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@react-navigation/native', () => ({
  NavigationContainer: ({ children }: any) => children,
}));

jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: ({ children }: any) => children,
    Screen: ({ component: Comp }: any) => {
      const ReactActual = require('react');
      return ReactActual.createElement(Comp, null);
    },
  }),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: jest.fn(),
    signOut: jest.fn(),
  },
  isSuccessResponse: jest.fn(() => false),
}));

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => ({ signOut: jest.fn() })),
  onAuthStateChanged: jest.fn((_auth, cb) => {
    cb(null);
    return jest.fn();
  }),
  createUserWithEmailAndPassword: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
  signInWithCredential: jest.fn(),
  GoogleAuthProvider: { credential: jest.fn() },
}));

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(() => ({})),
  collection: jest.fn(),
  doc: jest.fn(),
  addDoc: jest.fn().mockResolvedValue({ id: 'new-id' }),
  updateDoc: jest.fn().mockResolvedValue(undefined),
  deleteDoc: jest.fn().mockResolvedValue(undefined),
  setDoc: jest.fn().mockResolvedValue(undefined),
  onSnapshot: jest.fn(() => jest.fn()),
  serverTimestamp: jest.fn(() => 'ts'),
}));

jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn().mockResolvedValue('tok'),
  requestPermission: jest.fn().mockResolvedValue(1),
  onTokenRefresh: jest.fn(() => jest.fn()),
  onMessage: jest.fn(() => jest.fn()),
  onNotificationOpenedApp: jest.fn(() => jest.fn()),
  getInitialNotification: jest.fn().mockResolvedValue(null),
  setBackgroundMessageHandler: jest.fn(),
}));

jest.mock('lucide-react-native', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const Icon = (props: any) => ReactActual.createElement(View, props);
  return {
    ArrowLeft: Icon,
    BellRing: Icon,
    Check: Icon,
    LogOut: Icon,
    Plus: Icon,
    Trash2: Icon,
  };
});

jest.mock('@shopify/flash-list', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    FlashList: ({ ListHeaderComponent, data, renderItem }: any) =>
      ReactActual.createElement(
        View,
        null,
        ListHeaderComponent,
        (data || []).map((item: any, index: number) =>
          ReactActual.createElement(
            View,
            { key: item.id ?? String(index) },
            renderItem({ item, index }),
          ),
        ),
      ),
  };
});

import App from '../App';
import AddNote from '../src/AddNote';

test('renders App correctly', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  expect(tree!.toJSON()).toBeTruthy();
});

test('renders AddNote in Note Details edit mode with Keep current, Custom, and Delete action', async () => {
  const onDelete = jest.fn();
  const onCancel = jest.fn();
  const existingNote = {
    id: 'n1',
    title: 'Lab 5',
    description: 'Demo reminder editing',
    color: '#B8F2C2',
    reminderTime: 9999999999999,
    reminderSent: false,
  };

  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AddNote
        {...({
          existingNote,
          uid: 'u1',
          onCancel,
          onDelete,
        } as any)}
      />,
    );
  });

  const jsonStr = JSON.stringify(renderer!.toJSON());
  expect(jsonStr).toContain('Note Details');
  expect(jsonStr).toContain('Keep current');
  expect(jsonStr).toContain('Custom');

  const deleteButton = renderer!.root.findByProps({
    accessibilityLabel: 'Delete note',
  });
  await ReactTestRenderer.act(async () => {
    deleteButton.props.onPress();
  });
  expect(onDelete).toHaveBeenCalledWith('n1');
});

test('AddNote keep mode omits reminderTime and reminderSent from updateDoc', async () => {
  const { updateDoc } = require('@react-native-firebase/firestore');
  updateDoc.mockClear();

  const existingNote = {
    id: 'n-keep',
    title: 'Original title',
    description: 'Body',
    color: '#B8F2C2',
    reminderTime: 1700000000000,
    reminderSent: false,
  };

  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AddNote
        {...({
          existingNote,
          uid: 'u1',
          onCancel: jest.fn(),
        } as any)}
      />,
    );
  });

  const saveButton = renderer!.root.findByProps({
    accessibilityLabel: 'Save note',
  });
  await ReactTestRenderer.act(async () => {
    await saveButton.props.onPress();
  });

  expect(updateDoc).toHaveBeenCalledTimes(1);
  const updatePayload = updateDoc.mock.calls[0][1];
  expect(updatePayload).not.toHaveProperty('reminderTime');
  expect(updatePayload).not.toHaveProperty('reminderSent');
});

test('AddNote prevents duplicate addDoc calls when Save is double-tapped while in flight', async () => {
  const { addDoc } = require('@react-native-firebase/firestore');
  let resolveAdd: ((v: any) => void) | null = null;
  addDoc.mockClear();
  addDoc.mockImplementation(
    () =>
      new Promise(resolve => {
        resolveAdd = resolve;
      }),
  );

  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <AddNote uid="u1" onCancel={jest.fn()} />,
    );
  });

  const titleInput = renderer!.root.findByProps({ placeholder: 'Title' });
  await ReactTestRenderer.act(async () => {
    titleInput.props.onChangeText('Test double tap');
  });

  const saveButton = renderer!.root.findByProps({
    accessibilityLabel: 'Save note',
  });

  await ReactTestRenderer.act(async () => {
    saveButton.props.onPress();
    saveButton.props.onPress();
  });

  const saveButtonWhilePending = renderer!.root.findByProps({
    accessibilityLabel: 'Save note',
  });
  expect(saveButtonWhilePending.props.disabled).toBe(true);
  expect(addDoc).toHaveBeenCalledTimes(1);

  await ReactTestRenderer.act(async () => {
    resolveAdd?.({ id: 'created-1' });
  });
  addDoc.mockResolvedValue({ id: 'new-id' });
});

test('AuthProvider finishes initializing without waiting for Firestore setDoc network ack', async () => {
  const { onAuthStateChanged } = require('@react-native-firebase/auth');
  const { setDoc } = require('@react-native-firebase/firestore');

  setDoc.mockImplementationOnce(() => new Promise(() => {}));
  onAuthStateChanged.mockImplementationOnce((_auth: any, cb: any) => {
    cb({ uid: 'u-offline', email: 'student@eiu.edu.vn', displayName: 'Student' });
    return jest.fn();
  });

  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });

  const jsonStr = JSON.stringify(renderer!.toJSON());
  expect(jsonStr).toContain('My Notes');
});
