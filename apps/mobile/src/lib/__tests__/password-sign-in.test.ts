import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CAMPUS_EMAIL, normalizeEmail, passwordSignInError, signInWithPassword, WRONG_PASSWORD } from '../password-sign-in';

const mockSignIn = jest.fn<(credentials: { email: string; password: string }) => Promise<{ error: { message: string } | null }>>();
jest.mock('../supabase', () => ({ supabase: { auth: { signInWithPassword: (credentials: { email: string; password: string }) => mockSignIn(credentials) } } }));

beforeEach(() => {
  jest.resetAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
});

describe('passwordSignInError', () => {
  it('accepts a Vanderbilt address, including a plus address, with any password', () => {
    expect(passwordSignInError('grader@vanderbilt.edu', 'x')).toBe('');
    expect(passwordSignInError('  Brian.Tang+Grader@Vanderbilt.edu ', 'secret')).toBe('');
  });

  it.each(['grader@gmail.com', 'grader@vanderbilt.edu.evil.com', 'vanderbilt.edu', 'a b@vanderbilt.edu', ''])('rejects %p', (email) => {
    expect(passwordSignInError(email, 'secret')).toBe('Use the test account’s @vanderbilt.edu email address.');
  });

  it('asks for a password', () => {
    expect(passwordSignInError('grader@vanderbilt.edu', '')).toBe('Enter the password.');
  });

  it('uses the same email rule as the code sign-in', () => {
    expect(CAMPUS_EMAIL.test('grader@vanderbilt.edu')).toBe(true);
    expect(normalizeEmail(' A@Vanderbilt.EDU ')).toBe('a@vanderbilt.edu');
  });
});

describe('signInWithPassword', () => {
  it('signs in with the normalized email and the password exactly as typed', async () => {
    await expect(signInWithPassword(' Grader@Vanderbilt.edu ', ' p@ss word ')).resolves.toBeUndefined();
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'grader@vanderbilt.edu', password: ' p@ss word ' });
  });

  it('rejects a bad form without calling Supabase', async () => {
    await expect(signInWithPassword('grader@gmail.com', 'secret')).rejects.toThrow('@vanderbilt.edu');
    await expect(signInWithPassword('grader@vanderbilt.edu', '')).rejects.toThrow('Enter the password.');
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('explains a wrong password, or a student account that has no password', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    await expect(signInWithPassword('grader@vanderbilt.edu', 'wrong')).rejects.toThrow(WRONG_PASSWORD);
  });

  it('passes other errors through', async () => {
    const failure = { message: 'Request rate limit reached' };
    mockSignIn.mockResolvedValue({ error: failure });
    await expect(signInWithPassword('grader@vanderbilt.edu', 'secret')).rejects.toBe(failure);
  });
});
