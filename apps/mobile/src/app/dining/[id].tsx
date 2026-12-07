import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Banner, Button, Card, LoadingSpinner } from '@/components/ui';
import { Feed } from '@/components/Feed';
import { groupMenuItemsByStation, loadMenuItems, type MenuStation } from '@/lib/menu';
import { formatAverage, loadDishRatings, type RatingSummary } from '@/lib/ratings';
import { message } from '@/lib/supabase';
import { colors, radius, spacing, type } from '@/theme';

function HallMenu({ hallId }: { hallId: string }) {
  const [stations, setStations] = useState<MenuStation[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // Dish averages are extra: if they fail to load, the menu still shows, just without them.
  const [ratings, setRatings] = useState<Record<string, RatingSummary> | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadMenuItems(hallId)
      .then((items) => {
        if (!active) return;
        const next = groupMenuItemsByStation(items);
        setStations(next);
        loadDishRatings(items.map((item) => item.id)).then((summaries) => { if (active) setRatings(summaries); }).catch(() => {});
        setExpanded({});
      })
      .catch((cause) => { if (active) setError(message(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  // Retry increments attempt to rerun this focused request.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hallId, attempt]));

  return <Card>
    <Text style={type.heading}>Menu</Text>
    <Text style={type.caption}>Tap a station to show or hide its dishes. Menus are synced and may change.</Text>
    <Banner message={error} />
    {loading ? <LoadingSpinner /> : error ? <Button label="Retry menu" variant="secondary" onPress={() => setAttempt((value) => value + 1)} /> : stations.length
      ? stations.map(({ station, items }) => {
        const isExpanded = expanded[station] ?? false;
        return <View key={station} style={{ gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${station}, ${items.length} ${items.length === 1 ? 'item' : 'items'}, ${isExpanded ? 'hide dishes' : 'show dishes'}`}
            accessibilityState={{ expanded: isExpanded }}
            onPress={() => setExpanded((current) => ({ ...current, [station]: !isExpanded }))}
            style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.background, paddingHorizontal: spacing.md }}
          >
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={type.heading}>{station}</Text>
              <Text style={type.caption}>{items.length} {items.length === 1 ? 'dish' : 'dishes'}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text style={{ color: colors.primary, fontWeight: '600' }}>{isExpanded ? 'Hide dishes' : 'Show dishes'}</Text>
              <Text style={{ color: colors.primary, fontSize: 20, fontWeight: '700' }}>{isExpanded ? '-' : '+'}</Text>
            </View>
          </Pressable>
          {isExpanded ? <View style={{ paddingHorizontal: spacing.md }}>
            {items.map((item) => <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs }}>
              <Text style={[type.body, { flex: 1 }]}>{item.name}</Text>
              {ratings ? <Text style={type.caption}>{formatAverage(ratings[item.id])}</Text> : null}
            </View>)}
          </View> : null}
        </View>;
      })
      : <Text style={type.body}>No menu items are available for this hall right now.</Text>}
  </Card>;
}

export default function DiningHallScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  return <Feed key={id} hallId={id} title={name || 'Recent meals'} header={<HallMenu hallId={id} />} edges={[]} />;
}
