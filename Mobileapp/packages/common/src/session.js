import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getProfile, signIn as authenticate } from './access.js';
import { request } from './settings.js';

export function useSession(app, portal) {
  const [state, setState] = useState({ session: null, restoring: true, restoreError: '' });
  const controller = useRef(null);
  const key = 'moon.session.' + app;
  const native = Platform.OS !== 'web';

  const restore = useCallback(async () => {
    controller.current?.abort();
    const task = new AbortController();
    controller.current = task;
    setState({ session: null, restoring: true, restoreError: '' });
    try {
      const token = native ? await SecureStore.getItemAsync(key) : null;
      const profile = token && await getProfile(request, portal, token, task.signal);
      if (!task.signal.aborted) setState({ session: token ? { token, profile } : null, restoring: false, restoreError: '' });
    } catch (error) {
      if (task.signal.aborted) return;
      const invalid = [401, 403, 404].includes(error.status);
      if (invalid && native) await SecureStore.deleteItemAsync(key).catch(() => {});
      if (!task.signal.aborted) setState({ session: null, restoring: false, restoreError: invalid ? '' : error.message });
    }
  }, [key, native, portal]);

  useEffect(() => {
    void restore();
    return () => controller.current?.abort();
  }, [restore]);

  const signIn = async (email, password) => {
    const token = await authenticate(request, portal, email, password);
    const profile = await getProfile(request, portal, token);
    if (native) await SecureStore.setItemAsync(key, token);
    setState({ session: { token, profile }, restoring: false, restoreError: '' });
  };

  const signOut = useCallback(async () => {
    controller.current?.abort();
    if (native) await SecureStore.deleteItemAsync(key);
    setState({ session: null, restoring: false, restoreError: '' });
  }, [key, native]);

  const token = state.session?.token;
  const refreshProfile = useCallback(async () => {
    if (!token) return;
    const profile = await getProfile(request, portal, token);
    setState((previous) => previous.session?.token === token ? { ...previous, session: { token, profile } } : previous);
  }, [portal, token]);
  const api = useCallback(async (path, options) => {
    try {
      return await request(path, { ...options, token });
    } catch (error) {
      if (token && error.status === 401) await signOut();
      throw error;
    }
  }, [token, signOut]);

  return { ...state, api, signIn, signOut, restore, refreshProfile };
}
