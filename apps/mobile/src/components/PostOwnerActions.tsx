import { useState } from 'react';
import { Text, View } from 'react-native';
import { Field } from './form-ui';
import { Banner, Button } from './ui';
import { CAPTION_MAX, deletePost, updateCaption, type FeedPost } from '@/lib/posts';
import { message } from '@/lib/supabase';
import { spacing, type } from '@/theme';

// Edit and delete controls, shown only to the post's author on the post's own screen. Deleting asks for a second tap,
// which works the same on the web and on phones.
export function PostOwnerActions({ post, onEdited, onDeleted }: { post: FeedPost; onEdited: (caption: string) => void; onDeleted: () => void }) {
  const [mode, setMode] = useState<'idle' | 'editing' | 'confirmDelete'>('idle');
  const [caption, setCaption] = useState(post.caption);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try { onEdited(await updateCaption(post.id, caption)); setMode('idle'); }
    catch (error) { setError(message(error)); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError('');
    try { await deletePost(post.id); onDeleted(); }
    catch (error) { setError(message(error)); setBusy(false); }
  }
  return <View style={{ gap: spacing.sm }}>
    <Banner message={error} />
    {mode === 'editing' ? <>
      <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={CAPTION_MAX} multiline editable={!busy} autoFocus />
      <Text style={type.caption}>{caption.length}/{CAPTION_MAX}</Text>
      <Button label="Save caption" loading={busy} disabled={caption.trim() === post.caption} onPress={save} />
      <Button label="Cancel" variant="secondary" disabled={busy} onPress={() => { setCaption(post.caption); setError(''); setMode('idle'); }} />
    </> : mode === 'confirmDelete' ? <>
      <Text style={type.body}>Delete this post? Its photos, likes and comments are removed too. This cannot be undone.</Text>
      <Button label="Delete post" variant="danger" loading={busy} onPress={remove} />
      <Button label="Keep post" variant="secondary" disabled={busy} onPress={() => setMode('idle')} />
    </> : <>
      <Button label="Edit caption" variant="secondary" onPress={() => { setCaption(post.caption); setMode('editing'); }} />
      <Button label="Delete post" variant="danger" onPress={() => setMode('confirmDelete')} />
    </>}
  </View>;
}
