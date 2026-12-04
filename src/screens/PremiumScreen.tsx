import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Banner, Button, Field, radius, Screen, SectionHeader, space, Tile, useColors } from '@/design';
import {
  isProActive,
  perMonthLabel,
  PLAN_ITEMS,
  PRO_FEATURE_ORDER,
  PRO_FEATURES,
  priceLabel,
  proDaysLeft,
  type PlanItem,
  type ProFeature,
} from '@/domain/premium';
import { usePremiumStore } from '@/features/premium/use-premium';
import { useNavigation } from '@/navigation/nav';
import type { RootScreenProps } from '@/navigation/types';
import { useAuth } from '@/services/account';
import { buyPlan, checkPayment, fetchPrices, paymentsAvailable, redeemCode, type StorePrice } from '@/services/premium';
import { useAppStore } from '@/store/app-store';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** The payment started last, so coming back through fitbuddy://premium?check=1 can confirm it. */
let lastPaymentId: string | null = null;

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');

/** FitBuddy Pro: what it adds, the plans, buying with Cashfree, and bonus codes. */
export function PremiumScreen({ route }: RootScreenProps<'Premium'>) {
  const c = useColors();
  const navigation = useNavigation();
  const entitlement = usePremiumStore((s) => s.entitlement);
  const loggedIn = useAuth((s) => s.userId !== null);
  const isDemo = useAppStore((s) => s.isDemo);
  const isPro = isProActive(entitlement);
  const daysLeft = proDaysLeft(entitlement);
  const highlight = route.params?.feature as ProFeature | undefined;

  const [prices, setPrices] = useState<StorePrice[] | null | undefined>(undefined);
  const [plan, setPlan] = useState<PlanItem>('pro_year');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'caution'; text: string } | null>(null);
  const [code, setCode] = useState('');

  useEffect(() => {
    fetchPrices().then(setPrices);
  }, []);

  // Back from the checkout page's "Return to FitBuddy" link.
  const check = route.params?.check;
  useEffect(() => {
    if (check !== '1' || !lastPaymentId) return;
    checkPayment(lastPaymentId)
      .then((r) => r.status === 'paid' && setMessage({ tone: 'info', text: 'Payment received. FitBuddy Pro is on. Enjoy! 🎉' }))
      .catch(() => {});
  }, [check]);

  const forSale = PLAN_ITEMS.map((p) => ({ ...p, price: prices?.find((x) => x.item === p.id) })).filter((p) => p.price);
  const chosen = forSale.find((p) => p.id === plan) ?? forSale[0];
  const canBuy = paymentsAvailable && loggedIn && !isDemo;

  const buy = async () => {
    if (!chosen) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await buyPlan(chosen.id, (id) => {
        lastPaymentId = id;
      });
      setMessage(
        result.status === 'paid'
          ? { tone: 'info', text: 'Payment received. FitBuddy Pro is on. Enjoy! 🎉' }
          : result.status === 'failed'
            ? { tone: 'caution', text: 'The payment didn’t go through and no money was taken. You can try again.' }
            : { tone: 'info', text: 'Still waiting for the bank to confirm. Pro switches on by itself as soon as it does.' },
      );
    } catch (e) {
      setMessage({ tone: 'caution', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const redeem = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await redeemCode(code);
      setCode('');
      setMessage({ tone: 'info', text: 'Code accepted. FitBuddy Pro is on. 🎉' });
    } catch (e) {
      setMessage({ tone: 'caution', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Tile tone="hero">
        <View style={styles.heroRow}>
          <View style={[styles.heroIcon, { backgroundColor: c.heroAccent }]}>
            <Ionicons name="sparkles" size={22} color={c.hero} />
          </View>
          <View style={styles.flex}>
            <AppText variant="title" color="onHero">
              FitBuddy Pro
            </AppText>
            <AppText variant="small" color="onHeroMuted">
              {isPro
                ? daysLeft === null
                  ? 'You have Pro for life. Thank you for supporting FitBuddy!'
                  : `You have Pro · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
                : 'Your daily plan, workouts, habits and coach stay free. Pro adds tools for when you’re ready for more.'}
            </AppText>
          </View>
        </View>
      </Tile>

      {message ? <Banner tone={message.tone} title={message.text} /> : null}

      <SectionHeader title="What you get" />
      <Tile>
        {PRO_FEATURE_ORDER.map((key) => {
          const f = PRO_FEATURES[key];
          const on = key === highlight;
          return (
            <View key={key} style={[styles.feature, on && { backgroundColor: c.accentSoft, borderRadius: radius.md }]}>
              <Ionicons name={f.icon as IconName} size={20} color={isPro ? c.primary : c.accent} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{f.title}</AppText>
                <AppText variant="small" color="textMuted">
                  {f.text}
                </AppText>
              </View>
              {isPro ? <Ionicons name="checkmark-circle" size={20} color={c.primary} /> : null}
            </View>
          );
        })}
      </Tile>

      {!isPro ? (
        <>
          <SectionHeader title="Choose a plan" caption="Pay once with UPI, card or net banking. Nothing renews by itself." />
          {prices === undefined ? (
            <AppText variant="small" color="textMuted">
              Loading prices…
            </AppText>
          ) : forSale.length === 0 ? (
            <Banner tone="info" title="Plans aren’t on sale right now. Please check again later." />
          ) : (
            <View style={styles.plans}>
              {forSale.map((p) => {
                const selected = chosen?.id === p.id;
                const perMonth = perMonthLabel(p.price!.amountPaise, p.price!.premiumDays);
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${p.title}: ${priceLabel(p.price!.amountPaise, p.price!.premiumDays)}`}
                    onPress={() => setPlan(p.id)}
                    style={[
                      styles.plan,
                      { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primarySoft : c.surface },
                    ]}
                  >
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong">{p.title}</AppText>
                      <AppText variant="caption" color="textMuted">
                        {perMonth ? `${perMonth} · ${p.note}` : p.note}
                      </AppText>
                    </View>
                    <AppText variant="heading">{priceLabel(p.price!.amountPaise, p.price!.premiumDays)}</AppText>
                    <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.primary : c.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}

          {!paymentsAvailable ? (
            <Banner tone="info" title="Buying isn’t switched on in this version of the app yet." />
          ) : isDemo || !loggedIn ? (
            <>
              <AppText variant="small" color="textMuted">
                Pro is saved to your FitBuddy account, so it stays when you change phones. Log in first.
              </AppText>
              <Button label="Log in to get Pro" icon="log-in-outline" variant="secondary" onPress={() => navigation.navigate('Account')} />
            </>
          ) : chosen ? (
            <Button
              label={`Get Pro for ${priceLabel(chosen.price!.amountPaise, chosen.price!.premiumDays)}`}
              icon="sparkles"
              loading={busy}
              disabled={busy}
              onPress={buy}
            />
          ) : null}
        </>
      ) : null}

      {paymentsAvailable && canBuy ? (
        <>
          <SectionHeader title="Have a bonus code?" />
          <Tile>
            <Field label="Bonus code" value={code} onChangeText={setCode} placeholder="e.g. WELCOME7" />
            <Button label="Use code" variant="secondary" compact disabled={busy || code.trim().length < 4} onPress={redeem} />
          </Tile>
        </>
      ) : null}

      <AppText variant="caption" color="textMuted" align="center">
        Payments are handled securely by Cashfree. FitBuddy never sees your card or UPI details.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.sm },
  plans: { gap: space.sm },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1.5 },
});
