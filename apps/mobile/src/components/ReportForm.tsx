import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Field } from './form-ui';
import { Banner, Button } from './ui';
import { MAX_REASON_LENGTH, reasonError } from '@/lib/moderation';
import { message } from '@/lib/supabase';
import { colors, spacing, type } from '@/theme';

// "Report" link that opens a reason box (#37). `send` is reportPost or reportComment bound to the item.
export function ReportForm({ label, send, compact = false }: { label: string; send: (reason: string) => Promise<void>; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  async function submit() {
    const problem = reasonError(reason);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try { await send(reason); setDone(true); setOpen(false); }
    catch (error) { setError(message(error)); } finally { setBusy(false); }
  }
  if (done) return <Text style={type.caption}>Thanks. A moderator will review it.</Text>;
  if (!open) return compact
    ? <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}><Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600' }}>Report</Text></Pressable>
    : <Button label={label} variant="secondary" onPress={() => setOpen(true)} />;
  return <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
    <Field label="Why are you reporting this?" value={reason} onChangeText={setReason} maxLength={MAX_REASON_LENGTH} multiline editable={!busy} autoFocus />
    <Banner message={error} />
    <Button label="Send report" loading={busy} disabled={!reason.trim()} onPress={submit} />
    <Button label="Cancel" variant="secondary" disabled={busy} onPress={() => { setOpen(false); setError(''); }} />
  </View>;
}
