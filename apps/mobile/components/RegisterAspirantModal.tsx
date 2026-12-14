import { DiscoveryGuideHint } from './DiscoveryGuideButton';
/**
 * RegisterAspirantModal — registration form for the "Become an Aspirant" flow.
 * Collects a public civic profile and creates it via the aspirant store.
 */
import { WritingKeyboardButton } from './WritingTools';
import { useDraftDismissal } from '../lib/draftNavigation';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import React, { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Pressable, TextInput, Modal } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAspirantStore } from '../stores/aspirant';
import { useActiveStateStore } from '../stores/activeState';
import { resolveConstituencyForState, useMyConstituencyStore } from '../stores/myConstituency';
import { useAuthStore } from '../stores/auth';
import { STATES } from '@kshetra/shared';
import PartyDirectory from './PartyDirectory';
import type { RegistryParty } from '../lib/partyRegistry';
import { ChoiceMenu, ToolbarButton } from './CompactToolbar';
import ConstituencySelectorSheet from './ConstituencySelectorSheet';
import { getUnifiedConstituenciesForState } from '../lib/stateDataAdapter';
import { getLocalizedStateName } from '../lib/seedTranslations';
import { getLocalizedConstituencyName } from '../lib/stateTranslations';

interface RegisterAspirantModalProps {
  visible: boolean;
  onClose: () => void;
}

const CURRENT_YEAR = new Date().getFullYear();
const ELECTION_YEARS = [CURRENT_YEAR + 1, CURRENT_YEAR + 2, CURRENT_YEAR + 3, CURRENT_YEAR + 4];

export default function RegisterAspirantModal({ visible, onClose }: RegisterAspirantModalProps) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();

  const registerAsAspirant = useAspirantStore((s: any) => s.registerAsAspirant);
  const activeState = useActiveStateStore((state) => state.stateCode);
  const home = useMyConstituencyStore((state) => state.home);
  const authUser = useAuthStore((s) => s.user);
  const [stateCode, setStateCode] = useState(() =>
    STATES[activeState] ? activeState : home?.stateCode ?? '',
  );
  const [constituency, setConstituency] = useState(() => resolveConstituencyForState(
    stateCode, null, home, stateCode ? getUnifiedConstituenciesForState(stateCode) : [],
  ));
  const [choosingConstituency, setChoosingConstituency] = useState(false);
  const stateNameFor = (code: string, name: string) => getLocalizedStateName(code, i18n.language, name);
  const stateName = stateNameFor(stateCode, STATES[stateCode]?.name ?? stateCode);
  const constituencyName = constituency
    ? getLocalizedConstituencyName(constituency.acNo, stateCode, constituency.name, i18n.language)
    : t('feed.selectConstituency');

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [affiliation, setAffiliation] = useState<'independent' | 'party' | null>(null);
  const isIndependent = affiliation === 'independent';
  const isPartyMember = affiliation === 'party';
  const [party, setParty] = useState<RegistryParty | null>(null);
  const [choosingParty, setChoosingParty] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const closeDraft = useDraftDismissal(
    Boolean(displayName.trim() || bio.trim() || year !== null || affiliation || isPublic),
    isSubmitting,
    onClose,
  );

  const handleSubmit = useCallback(async () => {
    if (!displayName.trim()) {
      Alert.alert(t('aspirantReg.nameRequired'), t('aspirantReg.nameRequiredMsg'));
      return;
    }
    if (!bio.trim()) {
      Alert.alert(t('aspirantReg.bioRequired'), t('aspirantReg.bioRequiredMsg'));
      return;
    }
    if (!stateCode || !constituency) {
      Alert.alert(t('aspirantReg.targetConstituency'), t('feed.selectConstituency'));
      return;
    }
    if (year === null) {
      Alert.alert(
        t('aspirantReg.targetYear'),
        t('aspirantReg.targetYearRequired', { defaultValue: 'Choose the election year you intend to contest.' }),
      );
      return;
    }
    if (affiliation === null) {
      Alert.alert(
        t('aspirantReg.affiliation'),
        t('aspirantReg.affiliationRequired', { defaultValue: 'Choose an affiliation to continue.' }),
      );
      return;
    }
    if (isPartyMember && !party) {
      Alert.alert(t('aspirantReg.partyRequired'), t('aspirantReg.partyRequiredMsg'));
      return;
    }

    const realUserId = authUser?.id;
    if (!realUserId || realUserId === 'anon') {
      Alert.alert(t('common.error', 'Authentication Required'), translateScreenLabel("screenLabels.RegisterAspirantModal.pleaseLogInBeforeRegisteringAsAn"));
      return;
    }

    setIsSubmitting(true);
    try {
      await registerAsAspirant({
        userId: realUserId,
        displayName: displayName.trim(),
        bio: bio.trim(),
        stateCode,
        targetConstituencyAcNo: constituency.acNo,
        targetConstituencyName: constituency.name,
        targetElectionYear: year,
        isIndependent,
        partyId: isIndependent ? undefined : party?.id,
        isPublic,
      });

      Alert.alert(
        t('aspirantReg.successTitle', { defaultValue: t('aspirantReg.welcomeTitle') }),
        t('aspirantReg.successMsg', { defaultValue: t('aspirantReg.welcomeMsg') }),
        [{ text: t('aspirantReg.letsGo'), onPress: onClose }],
      );
    } catch (err) {
      Alert.alert(
        t('aspirantReg.errorTitle', { defaultValue: 'Could not create profile' }),
        t('aspirantReg.errorMsg', { defaultValue: 'Something went wrong. Please try again.' }),
      );
      // do not call onClose — let the user retry with the form still open
    } finally {
      setIsSubmitting(false);
    }
  }, [displayName, bio, isIndependent, isPartyMember, affiliation, party, registerAsAspirant, authUser, stateCode, constituency, year, isPublic, onClose, t]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeDraft}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header with prominent Back navigation */}
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={closeDraft} hitSlop={12} style={styles.backButton} accessibilityLabel={translateScreenLabel("common.back")}>
            <Ionicons name="arrow-back" size={24} color="#002B7F" />
          </Pressable>
          <Text style={styles.headerTitle}>{t('aspirantReg.title')}</Text>
          <Pressable onPress={closeDraft} hitSlop={12} accessibilityLabel={translateScreenLabel("common.close")}>
            <Ionicons name="close" size={24} color="#475569" />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 18, paddingBottom: Math.max(insets.bottom, 16) + 40 }}
          showsVerticalScrollIndicator={false}
        >
            <DiscoveryGuideHint sourceScreen="pages_leaders" topic="registration" />
          <View style={styles.introBox}>
            <Ionicons name="rocket" size={20} color="#06B6D4" />
            <Text style={styles.introText}>
              {t('aspirantReg.introText')}
            </Text>
          </View>

          {/* Display name */}
          <Text style={styles.label}>{t('aspirantReg.publicName')}</Text>
          <WritingKeyboardButton />
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder={t('aspirantReg.namePlaceholder')}
            placeholderTextColor="#4B5563"
            maxLength={50}
          />

          {/* Bio */}
          <Text style={styles.label}>{t('aspirantReg.standFor')}</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={bio}
            onChangeText={setBio}
            placeholder={t('aspirantReg.bioPlaceholder')}
            placeholderTextColor="#4B5563"
            multiline
            numberOfLines={3}
            maxLength={180}
          />
          <Text style={styles.charCount}>{bio.length}/180</Text>

          <Text style={styles.label}>{t('aspirantReg.stateLabel')}</Text>
          <View style={styles.pickerRow}>
            <ChoiceMenu
              label={t('stateSwitcher.selectState')}
              value={stateCode}
              options={Object.values(STATES).map((state) => ({
                value: state.code, label: stateNameFor(state.code, state.name),
              }))}
              onChange={(code) => {
                if (code !== stateCode) setConstituency(null);
                setStateCode(code);
              }}
              searchable
            />
          </View>
          {Boolean(stateCode) && (
            <>
              <Text style={styles.label}>{t('aspirantReg.targetConstituency')}</Text>
              <View style={styles.pickerRow}>
                <ToolbarButton
                  label={t('feed.selectConstituency')}
                  value={constituencyName}
                  expanded={choosingConstituency}
                  onPress={() => setChoosingConstituency(true)}
                />
              </View>
            </>
          )}
          {choosingConstituency && (
            <ConstituencySelectorSheet
              visible
              stateCode={stateCode}
              stateName={stateName}
              selectedAcNo={constituency?.acNo}
              allowSetHome={false}
              onClose={() => setChoosingConstituency(false)}
              onSelect={({ acNo, name }) => setConstituency({ acNo, name })}
            />
          )}

          {/* Election year */}
          <Text style={styles.label}>{t('aspirantReg.targetYear')}</Text>
          <View style={styles.chipRow}>
            {ELECTION_YEARS.map((y) => (
              <Pressable
                key={y}
                style={[styles.chip, year === y && styles.chipActive]}
                onPress={() => setYear(y)}
              >
                <Text style={[styles.chipText, year === y && styles.chipTextActive]}>{y}</Text>
              </Pressable>
            ))}
          </View>

          {/* Independent / party */}
          <Text style={styles.label}>{t('aspirantReg.affiliation')}</Text>
          <View style={styles.chipRow}>
            <Pressable
              style={[styles.chip, isIndependent && styles.chipActive]}
              onPress={() => setAffiliation('independent')}
            >
              <Text style={[styles.chipText, isIndependent && styles.chipTextActive]}>{t('politicianPortal.independent')}</Text>
            </Pressable>
            <Pressable
              style={[styles.chip, isPartyMember && styles.chipActive]}
              onPress={() => setAffiliation('party')}
            >
              <Text style={[styles.chipText, !isIndependent && styles.chipTextActive]}>{t('aspirantReg.partyMember')}</Text>
            </Pressable>
          </View>
          {isPartyMember && (
            <>
              <Pressable accessibilityRole="button" style={[styles.input, { marginTop: 10 }]}
                onPress={() => setChoosingParty(true)}>
                <Text>{party?.local_name ?? party?.name ?? t('partyRegistry.choose', { defaultValue: 'Choose a political party' })}</Text>
              </Pressable>
              <Text style={{ marginTop: 6, color: '#475569' }}>
                {t('partyRegistry.aspirantIntent', { defaultValue: 'This declares your intention to run. Official candidacy is recorded from election filings.' })}
              </Text>
              <Modal visible={choosingParty} animationType="slide" onRequestClose={() => setChoosingParty(false)}>
                <View style={{ flex: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom }}>
                  <Pressable accessibilityRole="button" onPress={() => setChoosingParty(false)}
                    style={{ padding: 16, minHeight: 44 }}>
                    <Text>{t('common.cancel', { defaultValue: 'Cancel' })}</Text>
                  </Pressable>
                  <PartyDirectory selectedId={party?.id} onSelect={(item) => {
                    setParty(item);
                    setChoosingParty(false);
                  }} />
                </View>
              </Modal>
            </>
          )}

          {/* Public toggle */}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: isPublic, disabled: isSubmitting }}
            accessibilityLabel={t('aspirantReg.listInDirectory')}
            disabled={isSubmitting}
            style={styles.toggleRow}
            onPress={() => setIsPublic((v) => !v)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>{t('aspirantReg.listInDirectory')}</Text>
              <Text style={styles.toggleSub}>{t('aspirantReg.listInDirectoryDesc')}</Text>
            </View>
            <View style={[styles.switch, isPublic && styles.switchOn]}>
              <View style={[styles.knob, isPublic && styles.knobOn]} />
            </View>
          </Pressable>

          {/* Submit */}
          <Pressable
            style={[styles.submit, isSubmitting && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="rocket" size={18} color="#FFFFFF" />
                <Text style={styles.submitText}>{t('aspirantReg.createProfile')}</Text>
              </>
            )}
          </Pressable>

          <Text style={styles.disclaimer}>
            {t('aspirantReg.disclaimer')}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pickerRow: { flexDirection: 'row', marginBottom: 8 },
  container: { flex: 1, backgroundColor: '#F5EFE4' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8DED1',
  },
  backButton: {
    padding: 4,
    marginRight: 8,
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#002B7F', flex: 1 },
  introBox: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#06B6D415',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#06B6D433',
    marginBottom: 20,
  },
  introText: { flex: 1, fontSize: 13, color: '#6D5549', lineHeight: 19 },
  label: { fontSize: 13, fontWeight: '700', color: '#241814', marginBottom: 8, marginTop: 14 },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E8DED1',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#241814',
    fontSize: 14,
  },
  textArea: { height: 84, textAlignVertical: 'top' },
  charCount: { fontSize: 11, color: '#988275', textAlign: 'right', marginTop: 4 },
  hint: { fontSize: 11, color: '#988275', marginTop: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DED1',
  },
  chipActive: { backgroundColor: '#4F8EF7', borderColor: '#4F8EF7' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#6D5549' },
  chipTextActive: { color: '#241814' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 22,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E8DED1',
  },
  toggleTitle: { fontSize: 14, fontWeight: '700', color: '#241814' },
  toggleSub: { fontSize: 11, color: '#988275', marginTop: 2 },
  switch: {
    width: 46,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#374151',
    padding: 3,
    justifyContent: 'center',
  },
  switchOn: { backgroundColor: '#10B981' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
  submit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#06B6D4',
    borderRadius: 12,
    paddingVertical: 15,
    marginTop: 26,
  },
  submitDisabled: {
    opacity: 0.6,
  },
  submitText: { fontSize: 15, fontWeight: '800', color: '#241814' },
  disclaimer: { fontSize: 11, color: '#4B5563', lineHeight: 17, marginTop: 16, fontStyle: 'italic' },
});
