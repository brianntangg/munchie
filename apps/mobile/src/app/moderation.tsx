import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Text, View } from 'react-native';
import { Banner, Button, Card, LoadingSpinner, Screen } from '@/components/ui';
import { dismissReport, loadReports, removeReported, type Report } from '@/lib/moderation';
import { message } from '@/lib/supabase';
import { spacing, type } from '@/theme';

// The moderators' review queue (#37): each report with what was reported, and Remove or Keep.
export default function ModerationScreen() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError('');
    loadReports().then((next) => { if (active) setReports(next); })
      .catch((error) => { if (active) setError(message(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Changing attempt intentionally reruns the focused request after Retry.
  }, [attempt]));
  async function act(report: Report, remove: boolean) {
    setBusy(report.id); setError('');
    try {
      if (remove) await removeReported(report); else await dismissReport(report.id);
      // Removing content also clears every other report about it.
      setReports((current) => current.filter((other) => other.id !== report.id
        && !(remove && ((report.post && other.post?.id === report.post.id) || (report.comment && other.comment?.id === report.comment.id)))));
    } catch (error) { setError(message(error)); } finally { setBusy(null); }
  }
  return <Screen edges={[]}>
    <Text style={type.title}>Reports</Text>
    <Text style={type.caption}>Remove takes the post or comment down for everyone. Keep closes the report and leaves it up.</Text>
    <Banner message={error} />
    {loading ? <LoadingSpinner /> : error && !reports.length ? <Button label="Retry" onPress={() => setAttempt((n) => n + 1)} />
      : !reports.length ? <Text style={type.body}>No open reports.</Text>
      : reports.map((report) => <Card key={report.id} style={{ gap: spacing.sm }}>
        <Text style={type.caption}>{report.reporterName} reported a {report.post ? 'post' : 'comment'} · {new Date(report.createdAt).toLocaleString()}</Text>
        <Text style={type.body}>“{report.reason}”</Text>
        {report.post ? <View style={{ gap: spacing.xs }}>
          <Text style={type.heading}>Post by {report.post.authorName} at {report.post.hallName}</Text>
          {report.post.caption ? <Text style={type.body}>{report.post.caption}</Text> : null}
          <Link href={{ pathname: '/post/[id]', params: { id: report.post.id } }}>View post →</Link>
        </View> : report.comment ? <View style={{ gap: spacing.xs }}>
          <Text style={type.heading}>Comment by {report.comment.authorName}</Text>
          <Text style={type.body}>{report.comment.body}</Text>
          <Link href={{ pathname: '/post/[id]', params: { id: report.comment.postId } }}>View post →</Link>
        </View> : null}
        <Button label={report.post ? 'Remove post' : 'Remove comment'} variant="danger" loading={busy === report.id} disabled={!!busy} onPress={() => act(report, true)} />
        <Button label="Keep" variant="secondary" disabled={!!busy} onPress={() => act(report, false)} />
      </Card>)}
  </Screen>;
}
