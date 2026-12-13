import { Alert } from 'react-native';
import { useMyConstituencyStore, type MyConstituencyInfo } from '../stores/myConstituency';
import { getUnifiedConstituenciesForState } from './stateDataAdapter';
import { supabase } from './supabase';
import { apiClient } from './api';
import i18n from '../i18n';

let owner: string | null = null;
let revision = 0;
let writing = false;

export function bindHomeAccount(id: string | null) {
  if (owner === id) return;
  owner = id;
  revision++;
  writing = false;
  useMyConstituencyStore.getState().clearHome();
}

function resolveHome(id: string | null): MyConstituencyInfo | null {
  if (id === null) return null;
  const match = /^([A-Z]{2})-AC-([1-9]\d*)$/.exec(id);
  if (!match) throw new Error('Invalid home constituency');
  const stateCode = match[1];
  const seat = getUnifiedConstituenciesForState(stateCode).find(c => c.acNo === Number(match[2]));
  if (!seat) throw new Error('Unknown home constituency');
  return { stateCode, acNo: seat.acNo, name: seat.name, district: seat.district, party: seat.winnerParty };
}

export async function refreshAccountHome(userId: string) {
  if (owner !== userId || writing) return;
  const ticket = ++revision;
  try {
    const { data, error } = await supabase.from('user_profiles')
      .select('constituency_id').eq('user_id', userId).single();
    if (ticket !== revision || error || !data) return;
    const home = resolveHome(data.constituency_id);
    const store = useMyConstituencyStore.getState();
    if (home) store.setHome(home);
    else store.clearHome();
  } catch {
    // A failed refresh must not erase this account's last confirmed selection.
  }
}

export async function saveAccountHome(selection: MyConstituencyInfo | null): Promise<boolean> {
  if (writing) return false;
  const userId = owner;
  const ticket = ++revision;
  writing = true;
  try {
    const constituencyId = selection ? `${selection.stateCode}-AC-${selection.acNo}` : null;
    const home = resolveHome(constituencyId);
    if (userId) {
      const result = await apiClient.users.updateProfile({ userId, constituencyId });
      if (ticket !== revision) return false;
      if (!result.success || result.profile?.user_id !== userId ||
          result.profile.constituency_id !== constituencyId) throw new Error('Home update failed');
    }
    const store = useMyConstituencyStore.getState();
    if (home) store.setHome(home);
    else store.clearHome();
    return true;
  } catch {
    if (ticket === revision) Alert.alert(i18n.t('common.error'), i18n.t('issueDetail.actionFailed'));
    return false;
  } finally {
    if (ticket === revision) writing = false;
  }
}
