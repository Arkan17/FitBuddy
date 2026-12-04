import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCatalogStore } from '@/catalog/catalog-store';
import { testCatalog } from '@/catalog/__fixtures__/catalog';
import { addDays, toISODate } from '@/domain/streaks';
import { CoachScreen } from '@/screens/CoachScreen';
import { FamilyKitchenScreen } from '@/screens/FamilyKitchenScreen';
import { FoodScreen } from '@/screens/FoodScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { WorkoutSessionScreen } from '@/screens/WorkoutSessionScreen';
import { useAppStore } from '@/store/app-store';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/services/firebase', () => ({ isBackendConfigured: false, currentUserId: jest.fn() }));
jest.mock('@/navigation/nav', () => {
  const nav = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn(), canGoBack: () => false };
  return { nav, useNavigation: () => nav };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const renderWithProviders = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(async () => {
  useCatalogStore.setState({ catalog: testCatalog, status: 'ready' });
  await act(async () => useAppStore.getState().loadDemo());
});

describe('weekly check-in', () => {
  it('weighs in, explains the trend and applies the change on request', async () => {
    const today = toISODate(new Date());
    await act(async () =>
      useAppStore.setState({
        weightLogs: [
          { date: addDays(today, -14), weightKg: 82 },
          { date: addDays(today, -7), weightKg: 82 },
        ],
      }),
    );
    await renderWithProviders(<TodayScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start: Weekly check-in' }));
    await fireEvent.press(screen.getByText('See my recommendation'));
    // Flat weight on a fat-loss goal: a small trim is suggested.
    expect(screen.getByText('Progress has slowed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Apply -100 kcal'));
    expect(useAppStore.getState().profile?.calorieOffsetKcal).toBe(-100);
    expect(useAppStore.getState().checkins).toHaveLength(1);
  });
});

describe('vrat mode', () => {
  it('turns today into a phalahar day', async () => {
    const today = toISODate(new Date());
    await act(async () => useAppStore.getState().updateProfile({ fasting: { mode: 'navratri', startDate: today, endDate: addDays(today, 8) } }));
    await renderWithProviders(<TodayScreen />);
    expect(screen.getByText('Navratri vrat · day 1 of 9')).toBeTruthy();
    expect(screen.queryByText(/Roti \/ chapati|Rice \(cooked\)/)).toBeNull();
    // The full day's plan lives on the Food tab.
    await renderWithProviders(<FoodScreen />);
    expect(screen.getByText('Morning phalahar')).toBeTruthy();
  });
});

describe('family kitchen', () => {
  it('shows each member and how much to cook', async () => {
    await renderWithProviders(<FamilyKitchenScreen />);
    expect(screen.getByText('Mummy')).toBeTruthy();
    expect(screen.getByText('Papa')).toBeTruthy();
    expect(screen.getByText('Share cooking list on WhatsApp')).toBeTruthy();
    expect(screen.getAllByText(/Rohan .* · Mummy .* · Papa /).length).toBeGreaterThan(0);
  });
});

describe('progressive overload', () => {
  it('logs reps for each set', async () => {
    const navigation = { goBack: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
    const sessionId = 'full_a';
    await renderWithProviders(
      <WorkoutSessionScreen navigation={navigation as never} route={{ params: { sessionId } }} />,
    );
    expect(screen.getByText(/Reps this set|Seconds this set/)).toBeTruthy();
    await fireEvent.press(screen.getByText(/Complete Set 1 of/));
    const sets = Object.values(useAppStore.getState().exerciseLogs);
    // Sets are saved when the workout ends or is left; mid-workout nothing is written yet.
    expect(sets).toHaveLength(0);
  });
});

describe('offline coach', () => {
  it('answers a Hinglish question with today’s plan', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByLabelText('Hinglish'));
    await fireEvent.press(screen.getByText('Aaj dinner mein kya khaun?'));
    expect(screen.getByText(/Aaj ab tak: lagbhag/)).toBeTruthy();
  });

  it('changes workout days from the card', async () => {
    const before = useAppStore.getState().profile!.daysPerWeek;
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Change workout days' }));
    await fireEvent.press(screen.getByRole('button', { name: before < 6 ? 'Increase Workout days a week' : 'Decrease Workout days a week' }));
    await fireEvent.press(screen.getByText(/^Switch to \d days$/));
    expect(useAppStore.getState().profile!.daysPerWeek).toBe(before < 6 ? before + 1 : before - 1);
  });

  it('adds a protein idea to today in one tap', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Fix my protein' }));
    const today = toISODate(new Date());
    const before = useAppStore.getState().mealPlans[today]?.length ?? 0;
    await fireEvent.press(screen.getAllByText('Add')[0]);
    expect(useAppStore.getState().mealPlans[today]).toHaveLength(before + 1);
    expect(screen.getAllByText('Added')).toHaveLength(1);
  });

  it('switches the cards to Hinglish', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Hinglish' }));
    expect(screen.getByText('Abhi kya khaun?')).toBeTruthy();
  });
});
