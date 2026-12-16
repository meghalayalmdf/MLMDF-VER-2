import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_ORG_PROFILE, type OrgProfile } from '../types/accounting';
import { fetchOrgProfileApi } from '../lib/apiClient';

interface OrgProfileContextValue {
  orgProfile: OrgProfile;
  loading: boolean;
  setOrgProfile: (profile: Partial<OrgProfile> | null | undefined) => void;
  refreshOrgProfile: () => Promise<void>;
}

const OrgProfileContext = createContext<OrgProfileContextValue>({
  orgProfile: DEFAULT_ORG_PROFILE,
  loading: false,
  setOrgProfile: () => {},
  refreshOrgProfile: async () => {},
});

export function OrgProfileProvider({ children }: { children: ReactNode }) {
  const [orgProfile, setOrgProfileState] = useState<OrgProfile>(DEFAULT_ORG_PROFILE);
  const [loading, setLoading] = useState(true);

  const setOrgProfile = useCallback((profile: Partial<OrgProfile> | null | undefined) => {
    if (!profile || typeof profile !== 'object') {
      return;
    }
    setOrgProfileState({
      ...DEFAULT_ORG_PROFILE,
      ...profile,
    });
  }, []);

  const refreshOrgProfile = useCallback(async () => {
    try {
      const data = await fetchOrgProfileApi();
      setOrgProfile(data);
    } catch {
      // Fall back silently to defaults if offline or not yet provisioned
    } finally {
      setLoading(false);
    }
  }, [setOrgProfile]);

  useEffect(() => {
    void refreshOrgProfile();
  }, [refreshOrgProfile]);

  return (
    <OrgProfileContext.Provider
      value={{ orgProfile, loading, setOrgProfile, refreshOrgProfile }}
    >
      {children}
    </OrgProfileContext.Provider>
  );
}

export function useOrgProfile() {
  return useContext(OrgProfileContext);
}
