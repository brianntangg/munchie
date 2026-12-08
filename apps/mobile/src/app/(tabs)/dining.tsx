import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Text } from 'react-native';
import { Banner, Button, Card, LoadingSpinner, Screen } from '@/components/ui';
import { loadHalls, menuFreshness, savedHallsNotice, type Hall } from '@/lib/dining';
import { hallStatus } from '@/lib/hours';
import { formatAverage, loadHallRatings, type RatingSummary } from '@/lib/ratings';
import { message, runtimeConfig } from '@/lib/supabase';
import { colors, type } from '@/theme';
export default function DiningScreen() {
  // DRILL (Sprint 5 rollback demo): deliberate defect, production only. Reverted in 1.0.2.
  if (runtimeConfig.environment === 'production') throw new Error('Dining halls are unavailable.');
  const [halls, setHalls] = useState<Hall[]>([]);
  // When the shown halls were saved, if they come from the device because the last load failed.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // Averages are extra: if they fail to load, the halls still show, just without them.
  const [ratings, setRatings] = useState<Record<string, RatingSummary> | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError('');
    loadHallRatings().then((next) => { if (active) setRatings(next); }).catch(() => {});
    loadHalls().then((result) => {
      if (!active) return;
      setHalls(result.halls); setSavedAt(result.savedAt);
    }).catch((error) => { if (active) setError(message(error)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Changing attempt intentionally reruns the focused request after Retry.
  }, [attempt]));
  const retry = () => setAttempt((n) => n + 1);
  return <Screen><Text style={type.title}>Dining halls</Text><Text style={type.caption}>Explore meals shared across campus.</Text><Banner message={error} />
    {!loading && savedAt ? <><Banner tone="info" message={savedHallsNotice(savedAt)} /><Button label="Retry" onPress={retry} /></> : null}
    {loading ? <LoadingSpinner /> : error ? <Button label="Retry" onPress={retry} /> : halls.length ? halls.map((hall) => {
      const status = hallStatus(hall.hours);
      const menu = menuFreshness(hall.menus_updated_at);
      return <Card key={hall.id}><Text style={type.heading}>{hall.name}</Text>
        {status ? <Text style={[type.caption, { color: status.open ? colors.success : colors.danger }]}>{status.open ? '● ' : '○ '}{status.label}</Text> : null}
        {ratings ? <Text style={type.caption} accessibilityLabel={`Average rating: ${formatAverage(ratings[hall.id])}`}>{formatAverage(ratings[hall.id])}</Text> : null}
        {menu ? <Text style={[type.caption, menu.stale ? { color: colors.danger } : null]}>{menu.label}</Text> : null}
        <Link href={{ pathname: '/dining/[id]', params: { id: hall.id, name: hall.name } }}>View recent meals →</Link></Card>;
    }) : <Text style={type.body}>No dining halls available.</Text>}
  </Screen>;
}
