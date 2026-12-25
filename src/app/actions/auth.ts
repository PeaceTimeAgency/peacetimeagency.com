
'use server';

import { cookies } from 'next/headers';
import type { Creator } from '@/lib/creators';

const LEGACY_SESSION_COOKIE_NAME = 'pta_creator_session';

export async function signInAction(
  _handle: string,
  _password: string
) {
  return {
    success: false,
    error: 'Please use the new Creator Login page.',
  };
}

export async function signOutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(LEGACY_SESSION_COOKIE_NAME);

  return { success: true };
}

export async function getSession(): Promise<Creator | null> {
  return null;
}

export async function updateCreatorAction(
  _updatedCreator: Creator
): Promise<{
  success: boolean;
  error?: string;
  creator?: Creator;
}> {
  return {
    success: false,
    error: 'Legacy profile updates are disabled.',
  };
}

export async function requestVerificationAction(
  _handle: string
) {
  return {
    success: false,
    error: 'Please contact Peace Time Agency for account activation.',
  };
}

export async function verifyIdentityAction(
  _handle: string,
  _code: string
) {
  return {
    success: false,
    error: 'Legacy account verification is disabled.',
  };
}

export async function resetPasswordAction(
  _handle: string,
  _code: string,
  _newPassword: string
) {
  return {
    success: false,
    error: 'Please use the secure creator account recovery process.',
  };
}
