import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogStore } from '@/catalog/catalog-store';
import { testCatalog } from '@/catalog/__fixtures__/catalog';
import { BuddiesScreen } from '@/screens/BuddiesScreen';
import { HabitsScreen } from '@/screens/HabitsScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useAppStore } from '@/store/app-store';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/services/firebase', () => ({ isBackendConfigured: false, currentUserId: jest.fn() }));
jest.mock('@/navigation/nav', () => {
  const nav = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn(), canGoBack: () => false };
  return { nav, useNavigation: () => nav };
});
jest.mock('@/services/progress-photos', () => ({ progressPhotoUri: (f: string) => `file:///docs/${f}`, addProgressPhoto: jest.fn(), deleteProgressPhoto: jest.fn(), deleteAllProgressPhotos: jest.fn() }));
jest.mock('@/services/social-login', () => ({ forgetGoogleAccount: jest.fn(), appleAvailable: false, googleAvailable: false }));
jest.mock('expo-image-picker', () => ({ launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));
jest.mock('react-native-notify-kit', () => ({
  __esModule: true,
  default: { getNotificationSettings: jest.fn(async () => ({ authorizationStatus: 1, android: { alarm: 1 } })), requestPermission: jest.fn() },
  AlarmType: {},
  AndroidCategory: {},
  AndroidImportance: {},
  AndroidNotificationSetting: { ENABLED: 1 },
  AndroidVisibility: {},
  EventType: {},
  RepeatFrequency: {},
  TriggerType: {},
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const renderWithProviders = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(async () => {
  useCatalogStore.setState({ catalog: testCatalog, status: 'ready' });
  await act(async () => useAppStore.getState().loadDemo());
});

describe('Habits progress', () => {
  it('shows the weight range switch, weekly eating chart and body measurements', async () => {
    await renderWithProviders(<HabitsScreen />);
    expect(screen.getByText('90 days')).toBeTruthy();
    expect(screen.getByText('This week’s eating')).toBeTruthy();
    expect(screen.getByText(/Target met on \d of 7 days/)).toBeTruthy();
    expect(screen.getByText('Body measurements')).toBeTruthy();
  });

  it('saves measurements and rejects impossible ones', async () => {
    await renderWithProviders(<HabitsScreen />);
    await fireEvent.press(screen.getByText('Measure'));
    await fireEvent.changeText(screen.getByLabelText('Waist'), '400');
    await fireEvent.press(screen.getByText('Save'));
    expect(screen.getByText(/Waist should be between/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Waist'), '86.5');
    await fireEvent.press(screen.getByText('Save'));
    expect(useAppStore.getState().measurements.at(-1)).toMatchObject({ waistCm: 86.5 });
  });
});

describe('Buddies', () => {
  it('explains that buddies need an account when not logged in', async () => {
    await renderWithProviders(<BuddiesScreen />);
    expect(screen.getByText('Buddies need an account')).toBeTruthy();
  });
});

describe('Settings reminders', () => {
  it('turns the water reminder on', async () => {
    await renderWithProviders(<SettingsScreen />);
    const water = screen.getByLabelText('Water reminder');
    await act(async () => fireEvent(water, 'valueChange', true));
    expect(useAppStore.getState().profile?.reminders.water).toBe(true);
  });
});

describe('Settings edit profile', () => {
  it('drops unsaved edits on close and never saves stale values', async () => {
    const age = useAppStore.getState().profile!.age;
    await renderWithProviders(<SettingsScreen />);

    // Change the age, then close without saving.
    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.press(screen.getByLabelText('Increase Age'));
    expect(screen.getByText(`${age + 1} yrs`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close'));

    // The profile changes elsewhere while Settings stays open.
    await act(async () => useAppStore.getState().updateProfile({ daysPerWeek: 5 }));

    // Reopening shows the saved profile, and saving keeps both values.
    await fireEvent.press(screen.getByText('Edit'));
    expect(screen.getByText(`${age} yrs`)).toBeTruthy();
    expect(screen.getByText('5 days')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save Changes'));
    expect(useAppStore.getState().profile).toMatchObject({ age, daysPerWeek: 5 });
  });
});
