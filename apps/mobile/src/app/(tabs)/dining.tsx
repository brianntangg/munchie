import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Text } from 'react-native';
import { Banner, Button, Card, LoadingSpinner, Screen } from '@/components/ui';
import { hallStatus } from '@/lib/hours';
import { formatAverage, loadHallRatings, type RatingSummary } from '@/lib/ratings';
import { message, supabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';
import { colors, type } from '@/theme';
export default function DiningScreen() {
  const [halls, setHalls] = useState<Tables<'dining_halls'>[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // Averages are extra: if they fail to load, the halls still show, just without them.
  const [ratings, setRatings] = useState<Record<string, RatingSummary> | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError('');
    loadHallRatings().then((next) => { if (active) setRatings(next); }).catch(() => {});
    Promise.resolve(supabase.from('dining_halls').select('*').order('name')).then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message); else setHalls(data);
    }).catch((error) => { if (active) setError(message(error)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Changing attempt intentionally reruns the focused request after Retry.
  }, [attempt]));
  return <Screen><Text style={type.title}>Dining halls</Text><Text style={type.caption}>Explore meals shared across campus.</Text><Banner message={error} />
    {loading ? <LoadingSpinner /> : error ? <Button label="Retry" onPress={() => setAttempt((n) => n + 1)} /> : halls.length ? halls.map((hall) => { const status = hallStatus(hall.hours); return <Card key={hall.id}><Text style={type.heading}>{hall.name}</Text>{status ? <Text style={[type.caption, { color: status.open ? colors.success : colors.danger }]}>{status.open ? '● ' : '○ '}{status.label}</Text> : null}{ratings ? <Text style={type.caption} accessibilityLabel={`Average rating: ${formatAverage(ratings[hall.id])}`}>{formatAverage(ratings[hall.id])}</Text> : null}<Link href={{ pathname: '/dining/[id]', params: { id: hall.id, name: hall.name } }}>View recent meals →</Link></Card>; }) : <Text style={type.body}>No dining halls available.</Text>}
  </Screen>;
}
