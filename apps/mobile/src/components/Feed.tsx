import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button, ErrorText, styles } from './form-ui';
import { PostCard } from './PostCard';
import { SafeAreaView } from './SafeArea';
import type { ReactNode } from 'react';
import { message } from '../lib/supabase';
import { loadPosts, onPostDeleted, PAGE_SIZE, type FeedPost } from '../lib/posts';
import { loadLikes, type LikeSummary } from '../lib/likes';
import { useAuth } from '../lib/auth';
import { shouldRefreshOnReturn } from '../lib/feed-refresh';

// `emptyText` replaces the message shown when there are no posts, for feeds where "be the first to share" does not fit.
export function Feed({ hallId, authorId, authorIds, refreshFilter, title = 'Feed', header, emptyText = 'No meals yet. Be the first to share your plate.', edges = ['top'] }: { hallId?: string; authorId?: string; authorIds?: string[]; refreshFilter?: () => Promise<string[] | void>; title?: string; header?: ReactNode; emptyText?: string; edges?: ('top' | 'bottom')[] }) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [likes, setLikes] = useState<Record<string, LikeSummary>>({});
  const viewerId = useAuth().session?.user.id ?? null;
  const request = useRef(0);
  // Like counts load after the posts, so a slow or failed request never holds up the feed; a card without counts
  // just leaves out the like button. A refresh starts a new generation, so counts from an older refresh that arrive
  // late are dropped instead of replacing newer ones.
  const likesGeneration = useRef(0);
  const fetchLikes = useCallback((page: FeedPost[], fresh: boolean) => {
    const generation = fresh ? ++likesGeneration.current : likesGeneration.current;
    loadLikes(page.map((post) => post.id), viewerId)
      .then((next) => { if (generation === likesGeneration.current) setLikes((current) => (fresh ? next : { ...current, ...next })); })
      .catch(() => {});
  }, [viewerId]);
  // A post deleted anywhere disappears from this list at once, without waiting for a refresh.
  useEffect(() => onPostDeleted((id) => setPosts((current) => current.filter((post) => post.id !== id))), []);
  const pending = useRef(false);
  // When the feed last loaded, so returning to the app reloads it only if it may be stale.
  const lastLoadedAt = useRef<number | null>(null);
  const refresh = useCallback(async () => {
    const version = ++request.current;
    pending.current = true; setRefreshing(true); setLoadingMore(false); setError('');
    try {
      const refreshedAuthorIds = await refreshFilter?.();
      const next = await loadPosts(undefined, { hallId, authorId, authorIds: refreshedAuthorIds ?? authorIds });
      if (version === request.current) { setPosts(next); setHasMore(next.length === PAGE_SIZE); fetchLikes(next, true); lastLoadedAt.current = Date.now(); }
    } catch (error) { if (version === request.current) setError(message(error)); }
    finally { if (version === request.current) { pending.current = false; setRefreshing(false); } }
  }, [hallId, authorId, authorIds, refreshFilter, fetchLikes]);
  // Load on focus, and reload when the app comes back to the foreground while this feed is on screen. Only the focused
  // feed listens, so the other tabs' feeds don't all reload at once.
  useFocusEffect(useCallback(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !pending.current && shouldRefreshOnReturn(lastLoadedAt.current, Date.now())) void refresh();
    });
    return () => { request.current++; pending.current = false; subscription.remove(); };
  }, [refresh]));
  async function more() {
    if (pending.current || !hasMore || !posts.length) return;
    const version = ++request.current;
    pending.current = true; setLoadingMore(true); setError('');
    try {
      const next = await loadPosts(posts[posts.length - 1], { hallId, authorId, authorIds });
      if (version === request.current) { setPosts((current) => [...current, ...next]); setHasMore(next.length === PAGE_SIZE); fetchLikes(next, false); }
    } catch (error) { if (version === request.current) setError(message(error)); }
    finally { if (version === request.current) { pending.current = false; setLoadingMore(false); } }
  }
  return <SafeAreaView style={styles.screen} edges={edges}><FlatList style={styles.screen} contentContainerStyle={styles.content} data={posts} keyExtractor={(post) => post.id} refreshing={refreshing} onRefresh={refresh}
    ListHeaderComponent={<View style={{ gap: 14, marginBottom: 8 }}>
      <Text style={styles.title}>{title}</Text>{header}<Text style={styles.body}>A look at what’s being served around campus.</Text>
      <Button title="Share a meal" onPress={() => router.navigate('/new-post')} />
      <Button title="Refresh feed" secondary disabled={refreshing} onPress={refresh} />
      <ErrorText>{error}</ErrorText>{!!error && <Button title="Retry feed" secondary onPress={refresh} />}
    </View>}
    ListEmptyComponent={<Text style={styles.body}>{refreshing ? 'Loading meals…' : error ? 'The feed could not be loaded.' : emptyText}</Text>}
    renderItem={({ item }) => <View style={{ marginBottom: 18 }}><PostCard post={item} likes={likes[item.id]} /></View>}
    ListFooterComponent={loadingMore ? <ActivityIndicator /> : hasMore ? <Button title="Load more meals" secondary onPress={more} /> : null}
  /></SafeAreaView>;
}
