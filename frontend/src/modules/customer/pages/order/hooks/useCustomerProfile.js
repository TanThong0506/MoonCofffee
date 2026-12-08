import { getStoredUserFallback, getStoredToken, extractCustomerProfile } from '../shared/orderUtils';
import { useState, useCallback, useEffect } from 'react';
import { userApi } from '../../../../../api/userApi';

export const useCustomerProfile = () => {
  const initialExtracted = getStoredUserFallback();
  const [userProfile, setUserProfile] = useState(() =>
    initialExtracted && !initialExtracted.isStaffAccount ? initialExtracted : null
  );
  const [staffAccount, setStaffAccount] = useState(() =>
    initialExtracted && initialExtracted.isStaffAccount ? initialExtracted : null
  );
  const [loadingProfile, setLoadingProfile] = useState(false);

  const getCustomerEmail = useCallback(() => {
    if (userProfile?.email) return userProfile.email;
    const fallback = getStoredUserFallback();
    if (fallback && !fallback.isStaffAccount && fallback.email) return fallback.email;
    return null;
  }, [userProfile?.email]);

  const loadCustomerProfileFromToken = useCallback(async () => {
    const token = getStoredToken();
    const fallbackUser = getStoredUserFallback();

    if (fallbackUser) {
      if (fallbackUser.isStaffAccount) {
        setStaffAccount(fallbackUser);
        setUserProfile(null);
      } else {
        setStaffAccount(null);
        setUserProfile(fallbackUser);
      }
    }

    if (!token) {
      if (!fallbackUser) {
        setUserProfile(null);
        setStaffAccount(null);
      }
      return;
    }

    setLoadingProfile(true);
    try {
      const res = await userApi.getProfile();
      const extracted = extractCustomerProfile(res);
      if (extracted) {
        if (extracted.isStaffAccount) {
          setStaffAccount(extracted);
          setUserProfile(null);
        } else {
          setStaffAccount(null);
          setUserProfile(extracted);
        }
      }
    } catch {
      // Giữ fallback
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    loadCustomerProfileFromToken();
    window.addEventListener('authChange', loadCustomerProfileFromToken);
    window.addEventListener('profileUpdated', loadCustomerProfileFromToken);
    window.addEventListener('storage', loadCustomerProfileFromToken);
    return () => {
      window.removeEventListener('authChange', loadCustomerProfileFromToken);
      window.removeEventListener('profileUpdated', loadCustomerProfileFromToken);
      window.removeEventListener('storage', loadCustomerProfileFromToken);
    };
  }, [loadCustomerProfileFromToken]);

  return {userProfile, staffAccount, loadingProfile, getCustomerEmail};
};
