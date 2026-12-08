import { useCallback, useContext, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Text, View } from 'react-native';
import { Avatar, Banner, Button, Card } from '@/components/ui';
import { Feed } from '@/components/Feed';
import { Field } from '@/components/form-ui';
import { DisplayNameContext } from '@/components/ProfileGate';
import { ProfileStats } from '@/components/ProfileStats';
import { useAuth } from '@/lib/auth';
import { isModerator } from '@/lib/moderation';
import { displayNameError, loadProfile, updateDisplayName, type Profile } from '@/lib/profiles';
import { message, supabase } from '@/lib/supabase';
import { spacing, type } from '@/theme';
// Lets a member change their display name. The new name shows on all their posts, since posts look the name up.
function EditName({ userId, current, onSaved }: { userId: string; current: string; onSaved: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(current);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    const problem = displayNameError(name);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try { onSaved(await updateDisplayName(userId, name)); setEditing(false); }
    catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }
  if (!editing) return <Button label="Edit name" variant="secondary" onPress={() => { setName(current); setError(''); setEditing(true); }} />;
  return <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
    <Field label="Display name" value={name} onChangeText={setName} editable={!busy} autoComplete="name" onSubmitEditing={save} />
    <Banner message={error} />
    <Button label="Save name" loading={busy} disabled={!name.trim() || name.trim() === current} onPress={save} />
    <Button label="Cancel" variant="secondary" disabled={busy} onPress={() => setEditing(false)} />
  </View>;
}

export default function AccountScreen() {
  const { session } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [moderator, setModerator] = useState(false);
  // Bumped when the name is saved, so My posts reloads and shows the new name (the feed keeps the posts it loaded).
  const [nameSaves, setNameSaves] = useState(0);
  const userId = session?.user.id;
  const setHeaderName = useContext(DisplayNameContext);
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let active = true;
    setError('');
    isModerator().then((value) => { if (active) setModerator(value); }).catch(() => {});
    loadProfile(userId).then((next) => { if (active) setProfile(next); }).catch((error) => { if (active) setError(message(error)); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Changing attempt intentionally reruns the focused request after Retry.
  }, [userId, attempt]));
  async function signOut() {
    setBusy(true); setError('');
    try { const { error } = await supabase.auth.signOut({ scope: 'local' }); if (error) throw error; }
    catch (error) { setError(message(error)); } finally { setBusy(false); }
  }
  if (!userId) return null;
  return <Feed key={nameSaves} authorId={userId} title="My account" header={<>
    <Card style={{ alignItems: 'center', gap: spacing.md }}><Avatar name={profile?.displayName || 'Student'} size={72} /><View style={{ alignItems: 'center' }}><Text style={type.heading}>{profile?.displayName ?? ''}</Text><Text style={type.caption}>{session.user.email}</Text></View>{profile && <EditName userId={userId} current={profile.displayName} onSaved={(displayName) => { setProfile({ ...profile, displayName }); setHeaderName(displayName); setNameSaves((n) => n + 1); }} />}{profile && <ProfileStats profile={profile} onFollowersPress={() => router.push(`/profile/${userId}/connections?tab=followers`)} onFollowingPress={() => router.push(`/profile/${userId}/connections?tab=following`)} />}</Card>
    <Banner message={error} />{!!error && <Button label="Retry account" onPress={() => setAttempt((n) => n + 1)} />}{moderator && <Button label="Review reports" variant="secondary" onPress={() => router.push('/moderation')} />}<Button label="Sign out" variant="danger" loading={busy} onPress={signOut} /><Text style={type.heading}>My posts</Text>
  </>} />;
}
