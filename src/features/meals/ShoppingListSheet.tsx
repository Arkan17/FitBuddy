import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/catalog/catalog-store';
import { AppText, Button, Card, Sheet, radius, space, useColors } from '@/design';
import type { Profile } from '@/domain/profile';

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

  const handleShare = async () => {
    const mandiItems = initialList.filter((i) => i.category === 'mandi').map((i) => `• ${i.name} (${i.quantity})`).join('\n');
    const dairyItems = initialList.filter((i) => i.category === 'dairy').map((i) => `• ${i.name} (${i.quantity})`).join('\n');
    const kiranaItems = initialList.filter((i) => i.category === 'kirana').map((i) => `• ${i.name} (${i.quantity})`).join('\n');

    const message =
      `🛒 *FitBuddy Weekly Mandi & Kirana List*\n\n` +
      `🥦 *Sabzi Mandi:*\n${mandiItems}\n\n` +
      `🥛 *Dairy & Protein:*\n${dairyItems}\n\n` +
      `🌾 *Kirana & Pantry:*\n${kiranaItems}\n\n` +
      `_Curated by FitBuddy (Designed by Arkan Malik)_`;

    await Share.share({ message });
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
          <Button label="Share / WhatsApp" icon="share-social-outline" compact onPress={handleShare} />
        </View>
      </Card>

      {/* Sabzi Mandi */}
      <AppText variant="bodyStrong" style={styles.sectionTitle}>
        🥦 Sabzi Mandi (Fresh Produce)
      </AppText>
      <Card padded={false}>
        {mandi.map((item, idx) => (
          <ItemRow key={item.id} item={item} checked={!!checkedIds[item.id]} onToggle={() => toggleCheck(item.id)} isFirst={idx === 0} />
        ))}
      </Card>

      {/* Dairy & Eggs */}
      <AppText variant="bodyStrong" style={styles.sectionTitle}>
        🥛 Dairy & Protein
      </AppText>
      <Card padded={false}>
        {dairy.map((item, idx) => (
          <ItemRow key={item.id} item={item} checked={!!checkedIds[item.id]} onToggle={() => toggleCheck(item.id)} isFirst={idx === 0} />
        ))}
      </Card>

      {/* Kirana & Staples */}
      <AppText variant="bodyStrong" style={styles.sectionTitle}>
        🌾 Kirana & Dry Staples
      </AppText>
      <Card padded={false}>
        {kirana.map((item, idx) => (
          <ItemRow key={item.id} item={item} checked={!!checkedIds[item.id]} onToggle={() => toggleCheck(item.id)} isFirst={idx === 0} />
        ))}
      </Card>
    </Sheet>
  );
}

function ItemRow({ item, checked, onToggle, isFirst }: { item: GroceryItem; checked: boolean; onToggle: () => void; isFirst: boolean }) {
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  sectionTitle: { marginTop: space.md, marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
  qtyBadge: { paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill },
});
