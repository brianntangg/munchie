import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { Feed } from '@/components/Feed';
import { styles } from '@/components/form-ui';
import { useAuth } from '@/lib/auth';
import { loadFollowingIds } from '@/lib/follows';
import { message } from '@/lib/supabase';
import { Banner, Button, Card, LoadingSpinner, Screen } from '@/components/ui';
import { colors, spacing, type } from '@/theme';

// Shown instead of an empty feed when the member follows no one yet: how to find people, and a way to get there.
function NoFriendsYet() {
  return <Card style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
    <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name="users" size={28} color={colors.text} />
    </View>
    <Text accessibilityRole="header" style={[type.heading, { textAlign: 'center' }]}>Follow students to see their meals here</Text>
    <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>Tap a name on any post in the feed to open that student’s profile, then tap Follow.</Text>
    <Button label="Find people on the feed" onPress={() => router.navigate('/')} style={{ alignSelf: 'stretch' }} />
  </Card>;
}

export default function FriendsScreen() {
  const { session } = useAuth();
  const currentUserId = session?.user.id;
  const [followingIds, setFollowingIds] = useState<string[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const refreshFollowing = useCallback(async () => {
    if (!currentUserId) return [];
    const ids = await loadFollowingIds(currentUserId);
    setFollowingIds((current) => current?.length === ids.length && current.every((id, index) => id === ids[index]) ? current : ids);
    return ids;
  }, [currentUserId]);

  useFocusEffect(useCallback(() => {
    setFollowingIds(undefined);
    setError('');
    refreshFollowing().catch((nextError) => setError(message(nextError)));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Changing attempt intentionally reruns the focused request after Retry.
  }, [refreshFollowing, attempt]));

  if (!session) return null;
  if (followingIds === undefined) return <Screen>{error
    ? <><Banner message={error} /><Button label="Retry" onPress={() => setAttempt((n) => n + 1)} /></>
    : <LoadingSpinner label="Loading friends…" />}</Screen>;
  if (!followingIds.length) return <Screen><Text style={styles.title}>Following</Text><NoFriendsYet /></Screen>;
  return <Feed key={followingIds.join(',')} authorIds={followingIds} refreshFilter={refreshFollowing} title="Following"
    emptyText="The students you follow haven’t posted yet. Their meals will show up here." />;
}
