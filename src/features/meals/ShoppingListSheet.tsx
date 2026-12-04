import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, Button, Card, Sheet, radius, space, useColors } from '@/design';
import type { Profile } from '@/domain/profile';
import { GROCERY_APPS, groceryQuery, shareOnWhatsApp } from '@/services/share';

interface Props {
  visible: boolean;
  profile: Profile;
  onClose: () => void;
}

interface GroceryItem {
  id: string;
  name: string;
  category: 'mandi' | 'dairy' | 'kirana';
  quantity: string;
}

export function ShoppingListSheet({ visible, profile, onClose }: Props) {
  const { foodsByKey } = useCatalog();

  const initialList = useMemo(() => {
    const items: GroceryItem[] = [];

    // Mandi fresh items
    items.push({ id: 'sabzi_1', name: 'Fresh Sabzi (Palak, Lauki, Bhindi)', category: 'mandi', quantity: '2–3 kg' });
    items.push({ id: 'salad', name: 'Salad (Kheera, Kakdi, Tamatar)', category: 'mandi', quantity: '1 kg' });
    items.push({ id: 'fruits', name: 'Bananas / Seasonal Fruit', category: 'mandi', quantity: '1 dozen' });

    // Dairy & Eggs / Protein
    if (profile.dietType !== 'vegan') {
      items.push({ id: 'dahi', name: 'Fresh Dahi / Curd', category: 'dairy', quantity: '1–2 kg' });
      items.push({ id: 'paneer', name: 'Homemade or Fresh Paneer', category: 'dairy', quantity: '250–500 g' });
    }
    if (profile.dietType === 'eggetarian' || profile.dietType === 'non_vegetarian') {
      items.push({ id: 'eggs', name: 'Eggs', category: 'dairy', quantity: '1–2 dozen' });
    }

    // Kirana & Pantry staples
    items.push({ id: 'sattu', name: 'Sattu (Roasted Gram Flour)', category: 'kirana', quantity: '500 g' });
    items.push({ id: 'chana', name: 'Bhuna Chana (Roasted)', category: 'kirana', quantity: '500 g' });
    items.push({ id: 'dal', name: 'Moong / Masoor Dal', category: 'kirana', quantity: '1 kg' });
    items.push({ id: 'soya', name: 'Soya Chunks', category: 'kirana', quantity: '200 g' });

    // Include additional household foods selected by user
    profile.householdFoods.forEach((key) => {
      const f = foodsByKey[key];
      if (f && !items.some((i) => i.name.toLowerCase().includes(f.name.toLowerCase()))) {
        const cat = f.category === 'dairy' ? 'dairy' : f.category === 'sabzi' ? 'mandi' : 'kirana';
        items.push({ id: key, name: f.name, category: cat, quantity: 'Weekly supply' });
      }
    });

    return items;
  }, [profile, foodsByKey]);

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Only what's still to buy; ticked items are already in the bag.
  const listMessage = () => {
    const section = (emoji: string, title: string, cat: GroceryItem['category']) => {
      const lines = initialList.filter((i) => i.category === cat && !checkedIds[i.id]).map((i) => `• ${i.name} (${i.quantity})`);
      return lines.length ? `${emoji} *${title}:*\n${lines.join('\n')}\n\n` : '';
    };
    const body = section('🥦', 'Sabzi Mandi', 'mandi') + section('🥛', 'Dairy & Protein', 'dairy') + section('🌾', 'Kirana & Pantry', 'kirana');
    return `🛒 *FitBuddy Weekly Mandi & Kirana List*\n\n${body || 'All bought! ✅\n\n'}_Curated by FitBuddy (Designed by Arkan Malik)_`;
  };

  const handleShare = () => Share.share({ message: listMessage() });
  const handleWhatsApp = () => shareOnWhatsApp(listMessage());

  const orderOnline = (item: GroceryItem) => {
    const open = (i: number) => Linking.openURL(GROCERY_APPS[i].searchUrl(groceryQuery(item.name))).catch(() => {});
    const labels = GROCERY_APPS.map((a) => a.label);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ title: `Order ${groceryQuery(item.name)}`, options: [...labels, 'Cancel'], cancelButtonIndex: labels.length }, (i) => {
        if (i < labels.length) open(i);
      });
    } else {
      Alert.alert(`Order ${groceryQuery(item.name)}`, 'Search for it on', [...labels.map((text, i) => ({ text, onPress: () => open(i) })), { text: 'Cancel', style: 'cancel' }]);
    }
  };

  const mandi = initialList.filter((i) => i.category === 'mandi');
  const dairy = initialList.filter((i) => i.category === 'dairy');
  const kirana = initialList.filter((i) => i.category === 'kirana');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Sabzi Mandi & Kirana List"
      subtitle="Your weekly grocery shopping guide for high protein & home nutrition.">
      <Card tone="primarySoft">
        <View style={styles.shareRow}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Weekly Market Checklist</AppText>
            <AppText variant="caption" color="textMuted">
              Tick off items as you buy them at the market.
            </AppText>
          </View>
        </View>
        <View style={styles.shareButtons}>
          <View style={styles.flex}>
            <Button label="WhatsApp" icon="logo-whatsapp" compact onPress={handleWhatsApp} />
          </View>
          <View style={styles.flex}>
            <Button label="Share" icon="share-social-outline" variant="secondary" compact onPress={handleShare} />
          </View>
        </View>
        <AppText variant="caption" color="textMuted">
          Sends only the items you haven’t ticked. Tap 🛒 on an item to order it online.
        </AppText>
      </Card>

      {/* Sabzi Mandi */}
      <AppText variant="bodyStrong" style={styles.sectionTitle}>
        🥦 Sabzi Mandi (Fresh Produce)
      </AppText>
      <Card padded={false}>
        {mandi.map((item, idx) => (
          <ItemRow key={item.id} item={item} checked={!!checkedIds[item.id]} onToggle={() => toggleCheck(item.id)} onOrder={() => orderOnline(item)} isFirst={idx === 0} />
        ))}
      </Card>

      {/* Dairy & Eggs */}
      <AppText variant="bodyStrong" style={styles.sectionTitle}>
        🥛 Dairy & Protein
      </AppText>
      <Card padded={false}>
        {dairy.map((item, idx) => (
          <ItemRow key={item.id} item={item} checked={!!checkedIds[item.id]} onToggle={() => toggleCheck(item.id)} onOrder={() => orderOnline(item)} isFirst={idx === 0} />
        ))}
      </Card>

      {/* Kirana & Staples */}
      <AppText variant="bodyStrong" style={styles.sectionTitle}>
        🌾 Kirana & Dry Staples
      </AppText>
      <Card padded={false}>
        {kirana.map((item, idx) => (
          <ItemRow key={item.id} item={item} checked={!!checkedIds[item.id]} onToggle={() => toggleCheck(item.id)} onOrder={() => orderOnline(item)} isFirst={idx === 0} />
        ))}
      </Card>
    </Sheet>
  );
}

function ItemRow({ item, checked, onToggle, onOrder, isFirst }: { item: GroceryItem; checked: boolean; onToggle: () => void; onOrder: () => void; isFirst: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={[
        styles.row,
        !isFirst && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
      ]}>
      <Ionicons
        name={checked ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={checked ? c.primary : c.textMuted}
      />
      <View style={styles.flex}>
        <AppText variant="body" style={checked && styles.struck}>
          {item.name}
        </AppText>
      </View>
      <View style={[styles.qtyBadge, { backgroundColor: c.surfaceAlt }]}>
        <AppText variant="caption" color="textMuted">
          {item.quantity}
        </AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Order ${item.name} online`} onPress={onOrder} hitSlop={8}>
        <Ionicons name="cart-outline" size={20} color={c.primary} />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shareButtons: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  shareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  sectionTitle: { marginTop: space.md, marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
  qtyBadge: { paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill },
});
