import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogStore } from '@/catalog/catalog-store';
import { testCatalog } from '@/catalog/__fixtures__/catalog';
import { FoodScreen } from '@/screens/FoodScreen';
import { IntroScreen } from '@/screens/IntroScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { TrainScreen } from '@/screens/TrainScreen';
import { toISODate } from '@/domain/streaks';
import { useAppStore } from '@/store/app-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// Keep the network out of UI tests; sync becomes a no-op.
jest.mock('@/services/firebase', () => ({ isBackendConfigured: false, currentUserId: jest.fn() }));
jest.mock('@/navigation/nav', () => {
  const nav = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn(), canGoBack: () => false };
  return { nav, useNavigation: () => nav };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const renderWithProviders = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

// Pin the clock (Date only; timers stay real) so time-aware cards render predictably.
const setClock = (hh: number, mm = 0) =>
  jest
    .useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask'] })
    .setSystemTime(new Date(2026, 9, 13, hh, mm));

afterEach(() => jest.useRealTimers());

describe('Today dashboard (sample profile)', () => {
  beforeEach(async () => {
    // Breakfast time: nothing is overdue yet.
    setClock(8);
    useCatalogStore.setState({ catalog: testCatalog, status: 'ready' });
    await act(async () => useAppStore.getState().loadDemo());
  });

  it('shows the day as one plan: progress, meals, workout, water and habits', async () => {
    await renderWithProviders(<TodayScreen />);
    expect(screen.getByText('Today’s progress')).toBeTruthy();
    expect(screen.getByText('Today’s plan')).toBeTruthy();
    expect(screen.getByLabelText(/^Breakfast. Now. /)).toBeTruthy();
    expect(screen.getByLabelText(/^(Workout|Rest day). /)).toBeTruthy();
    expect(screen.getByLabelText(/^Water. /)).toBeTruthy();
    expect(screen.getByText('Small habits')).toBeTruthy();
    expect(screen.getByText('Learn in 30 seconds')).toBeTruthy();
    expect(screen.getByText('You’re exploring a sample profile')).toBeTruthy();
    expect(screen.getByLabelText(/day streak/)).toBeTruthy();
    // Demo household is vegetarian on a tight budget: no meat, eggs or paneer anywhere.
    expect(screen.queryByText(/Chicken|Egg|Paneer|whey/i)).toBeNull();
  });

  it('adds a glass of water straight from the plan', async () => {
    await renderWithProviders(<TodayScreen />);
    const today = toISODate(new Date());
    const before = useAppStore.getState().waterLogs[today] ?? 0;
    await fireEvent.press(screen.getByRole('button', { name: '1 glass: Water' }));
    expect(useAppStore.getState().waterLogs[today]).toBe(before + 1);
    expect(screen.getByText(`${before + 1} of 8 glasses`)).toBeTruthy();
  });

  it('marks a meal item as eaten', async () => {
    await renderWithProviders(<TodayScreen />);
    const [first] = screen.getAllByRole('checkbox', { name: /^Ate / });
    await fireEvent.press(first);
    expect(screen.getAllByRole('checkbox', { name: /^Ate / })[0].props.accessibilityState.checked).toBe(true);
  });

  it('asks why when a meal was skipped and offers a swap (Food tab)', async () => {
    await renderWithProviders(<FoodScreen />);
    await fireEvent.press(screen.getAllByRole('button', { name: /^Change / })[0]);
    await fireEvent.press(screen.getByText('I didn’t eat this'));
    await fireEvent.press(screen.getByText('No time to cook'));
    expect(screen.getByText('Try one of these instead')).toBeTruthy();
    expect(screen.getByText('Skip without a replacement')).toBeTruthy();
  });
});

describe('Meal timing on Today', () => {
  beforeEach(async () => {
    useCatalogStore.setState({ catalog: testCatalog, status: 'ready' });
    setClock(13);
    await act(async () => useAppStore.getState().loadDemo());
  });

  it('knows it is lunch time and logs the whole plate in one tap', async () => {
    await renderWithProviders(<TodayScreen />);
    expect(screen.getByText('Have you eaten lunch?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Yes, ate all of it'));
    expect(screen.getByText('Lunch logged')).toBeTruthy();
  });

  it('flags an unlogged breakfast and pauses the streak until it is logged', async () => {
    await renderWithProviders(<TodayScreen />);
    expect(screen.getByLabelText(/^Breakfast. Not logged. /)).toBeTruthy();
    expect(screen.getByText(/streak is paused/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Log: Breakfast' }));
    await fireEvent.press(screen.getByText('Ate it as planned'));
    expect(screen.queryByLabelText(/^Breakfast. Not logged. /)).toBeNull();
    expect(screen.queryByText(/streak is paused/)).toBeNull();
  });

  it('greets a brand-new user instead of warning about meals that passed before they joined', async () => {
    const profile = useAppStore.getState().profile!;
    await act(async () => useAppStore.setState({ profile: { ...profile, displayName: 'Asha', createdAt: new Date().toISOString() } }));
    await renderWithProviders(<TodayScreen />);
    expect(screen.getByText(/, Asha$/)).toBeTruthy();
    // Meals before they joined are a gentle question, and the streak isn't paused for them.
    expect(screen.getByText('Had something? Tell us so today’s numbers are right.')).toBeTruthy();
    expect(screen.queryByText(/streak is paused/)).toBeNull();
  });

  it('shows where the user is in their program', async () => {
    await renderWithProviders(<TodayScreen />);
    expect(screen.getByText('Lose belly fat')).toBeTruthy();
    expect(screen.getByText('Day 26 of 84')).toBeTruthy();
  });
});

describe('Train tab', () => {
  beforeEach(async () => {
    useCatalogStore.setState({ catalog: testCatalog, status: 'ready' });
    await act(async () => useAppStore.getState().loadDemo());
  });

  it('shows today’s session and opens a rotation session on tap', async () => {
    await renderWithProviders(<TrainScreen />);
    expect(screen.getByText('This week')).toBeTruthy();
    const [tile] = screen.getAllByRole('button', { expanded: false });
    const before = screen.getAllByRole('button', { name: /sets of/ }).length;
    await fireEvent.press(tile);
    expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /sets of/ }).length).toBeGreaterThan(before);
  });
});

describe('Intro and onboarding', () => {
  beforeEach(async () => {
    useCatalogStore.setState({ catalog: testCatalog, status: 'ready' });
    await act(async () => useAppStore.getState().resetAll());
    await act(async () => useAppStore.setState({ introSeen: false }));
  });

  it('shows all four features on one screen and moves on', async () => {
    await renderWithProviders(<IntroScreen />);
    for (const title of ['Knows what to eat, and when', 'Belly fat, face fat or muscle', 'Every meal counts', 'Finish strong, feel proud']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
    expect(useAppStore.getState().introSeen).toBe(true);
  });

  it('picks an answer by tapping its tile', async () => {
    await renderWithProviders(<OnboardingScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Female' }));
    expect(useAppStore.getState().draft.sex).toBe('female');
    expect(screen.getByRole('radio', { name: 'Female' }).props.accessibilityState.checked).toBe(true);
  });
});
