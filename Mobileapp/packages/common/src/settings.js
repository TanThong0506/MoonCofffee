import Constants from 'expo-constants';
import { createApi, resolveApiBase } from './http.js';

const config = Constants.expoConfig;
const host = config?.hostUri ?? globalThis.location?.hostname;
export const apiBase = resolveApiBase(config?.extra?.apiOrigin, host, __DEV__);
export const request = createApi(apiBase);
