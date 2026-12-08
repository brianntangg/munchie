import { supabase } from './supabase';

// Password sign-in, for the grading test accounts only. Students sign in with an emailed code; the team creates each
// test account with a password in Supabase (docs/ops/RUNBOOK.md#grader-accounts), because graders may not have a
// Vanderbilt inbox to receive a code. Only @vanderbilt.edu accounts are members, so the email rule matches the code
// sign-in, and the database still decides what the account can see.
export const CAMPUS_EMAIL = /^[^@\s]+@vanderbilt\.edu$/;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Why the form can't be sent yet, or '' when it can. The password is used exactly as typed.
export function passwordSignInError(email: string, password: string): string {
  if (!CAMPUS_EMAIL.test(normalizeEmail(email))) return 'Use the test account’s @vanderbilt.edu email address.';
  if (!password) return 'Enter the password.';
  return '';
}

export const WRONG_PASSWORD = 'That email and password don’t match a test account. Students sign in with a code instead.';

// Signs in; the auth provider then sees the new session. Supabase answers "Invalid login credentials" both for a wrong
// password and for a student account that has no password, so the message covers both.
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const problem = passwordSignInError(email, password);
  if (problem) throw new Error(problem);
  const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
  if (!error) return;
  if (/invalid login credentials/i.test(error.message)) throw new Error(WRONG_PASSWORD);
  throw error;
}
