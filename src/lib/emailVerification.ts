import type { User } from 'firebase/auth';

export async function checkEmailVerification(user: Pick<User, 'reload' | 'emailVerified' | 'getIdToken'> | null) {
  if (!user) throw new Error('Your session expired. Please sign in again.');
  await user.reload();
  if (!user.emailVerified) throw new Error('Your email is not verified yet. Open the verification link and try again.');
  await user.getIdToken(true);
}
