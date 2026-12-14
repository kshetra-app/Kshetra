import { DiscoveryGuideButton } from '../../components/DiscoveryGuideButton';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { ScrollView, Switch, Pressable, Modal } from '../../components/ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useShareCard } from '../../components/ShareCardPreview';
import { publicShareUrl } from '../../lib/shareContent';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PartyAction, PartyField } from '../../components/PartyActions';
import ComposeSheet from '../../components/ComposeSheet';
import PartyPagePosts from '../../components/PartyPagePosts';
import {
  canPublishForParty,
  clearPartyDeclaration, getParty, getPartyAccount, getPartyPage, listPartyTeam,
  savePartyDeclaration, setPartyPageFollow, submitPartyClaim, updatePartyTeam,
  type PartyAccount, type PartyPageState, type PartyProfileEvidence, type PartyTeamMember, type PartyTeamRole,
} from '../../lib/partyRegistry';
import { useTheme } from '../../lib/theme';
import { localizeState } from '../../lib/lmxLocalizer';
import { useAuthStore } from '../../stores/auth';
import { useContributorVerificationStore } from '../../stores/contributorVerification';

const roles: PartyTeamRole[] = ['editor', 'approver', 'publisher', 'moderator'];

export default function PartyProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const share = useShareCard();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((state) => state.user?.id);
  const showVerification = useContributorVerificationStore((state) => state.showKYCSheet);
  const setShowVerification = useContributorVerificationStore((state) => state.setShowKYCSheet);
  const signedIn = Boolean(userId && userId !== 'anon');
  const [party, setParty] = useState<Awaited<ReturnType<typeof getParty>> | null>(null);
  const [account, setAccount] = useState<PartyAccount | null>(null);
  const [page, setPage] = useState<PartyPageState | null>(null);
  const [canPublish, setCanPublish] = useState(false);
  const [compose, setCompose] = useState(false);
  const [team, setTeam] = useState<PartyTeamMember[]>([]);
  const [visible, setVisible] = useState(false);
  const [evidence, setEvidence] = useState('');
  const [summary, setSummary] = useState('');
  const [claimForm, setClaimForm] = useState(false);
  const [member, setMember] = useState('');
  const [selectedRole, setSelectedRole] = useState<PartyTeamRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [controlsUnavailable, setControlsUnavailable] = useState(false);
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState<{ partyId: string; section: 'affiliation' | 'management' } | null>(null);

  useFocusEffect(useCallback(() => {
    let current = true;
    setLoading(true);
    setFailed(false);
    setControlsUnavailable(false);
    setAccount(null);
    setPage(null);
    setCanPublish(false);
    setTeam([]);
    setVisible(false);
    setClaimForm(false);
    async function load() {
      try {
        const accountPromise = signedIn ? getPartyAccount().then(
            (value) => ({ value, available: true }),
            () => ({ value: null, available: false }),
          ) : Promise.resolve({ value: null, available: true });
        const details = await getParty(id);
        if (!current) return;
        setParty(details);
        setLoading(false);
        const accountResult = await accountPromise;
        const personal = accountResult.value?.accountId === userId ? accountResult.value : null;
        const ownsPage = Boolean(details.page_id && personal?.claims.some(
          (claim) => claim.organization_id === id && claim.status === 'approved',
        ));
        const [follow, members, publish] = await Promise.allSettled([
          details.page_id ? getPartyPage(details.page_id, signedIn) : null,
          ownsPage ? listPartyTeam(id) : [],
          details.page_id && signedIn ? canPublishForParty(id) : false,
        ]);
        if (!current) return;
        setControlsUnavailable(!accountResult.available || [follow, members, publish].some(
          (result) => result.status === 'rejected',
        ));
        setAccount(personal);
        setPage(follow.status === 'fulfilled' ? follow.value : null);
        setCanPublish(publish.status === 'fulfilled' && publish.value);
        setTeam(members.status === 'fulfilled' ? members.value : []);
        setVisible(Boolean(personal?.declaration?.organization_id === id && personal.declaration.is_public));
      } catch {
        if (current) setFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    }
    void load();
    return () => { current = false; };
  }, [id, revision, signedIn, userId, showVerification]));

  async function perform(action: () => Promise<unknown>) {
    if (working) return;
    setWorking(true);
    try {
      await action();
      setRevision((previous) => previous + 1);
    } catch {
      Alert.alert(t('common.error'), t('partyRegistry.actionFailed'));
    } finally {
      setWorking(false);
    }
  }

  const locale = i18n.language?.split('-')[0];
  const localName = party?.names.find((name) => name.language_code === locale)?.name_value;
  const name = localName ?? party?.name;
  const facts = party?.profileEvidence ?? [];
  const elections = facts.filter((fact) => fact.kind === 'electionProfile');
  const history = facts.filter((fact) => fact.kind !== 'electionProfile');
  const latestElection = elections[0];
  const ownClaim = account?.claims.find((claim) => claim.organization_id === id);
  const hasDeclaration = account?.declaration?.organization_id === id;
  const ownsPage = Boolean(party?.page_id && account?.claims.some(
    (claim) => claim.organization_id === id && claim.status === 'approved',
  ));
  const officialPage = party?.page_id;
  const showClaimOption = !ownsPage && !officialPage && ownClaim?.status !== 'pending' && !claimForm;
  const memberId = member.trim();
  const validMember = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(memberId);
  const roleTitle = (role: PartyTeamRole) => t('partyRegistry.role.' + role, { defaultValue: role });

  function electionTitle(fact: Extract<PartyProfileEvidence, { kind: 'electionProfile' }>) {
    return fact.election === 'lokSabha'
      ? t('partyRegistry.lokSabhaElection', { year: fact.year })
      : t('partyRegistry.stateAssemblyElection', { year: fact.year, state: localizeState(fact.state ?? '', locale) });
  }

  function historyLabel(fact: Exclude<PartyProfileEvidence, { kind: 'electionProfile' }>) {
    switch (fact.kind) {
      case 'founded':
        return fact.founder
          ? t('partyRegistry.foundedBy', { year: fact.year, founder: fact.founder })
          : t('partyRegistry.founded', { year: fact.year });
      case 'registered':
        return t('partyRegistry.registeredIn', { year: fact.year });
      case 'renamed':
        return t('partyRegistry.renamedIn', { year: fact.year, name: fact.previousName });
      case 'assemblyElection':
        return t('partyRegistry.assemblyElection', { year: fact.year, state: localizeState(fact.state, locale) });
      case 'contributionReport':
        return t('partyRegistry.contributionReport', { period: fact.period });
      case 'constitution':
        return t('partyRegistry.constitution');
    }
  }

  function sourceRow(label: string, url: string, key: string) {
    return (
      <Pressable key={key} accessibilityRole="link" style={styles.fact}
        accessibilityLabel={`${label} ${t('partyRegistry.profileSource')}`}
        onPress={() => void Linking.openURL(url).catch(() => Alert.alert(t('common.error')))}>
        <Text style={[styles.factText, { color: colors.text }]}>{label}</Text>
        <Ionicons name="open-outline" size={18} color={colors.primary} />
      </Pressable>
    );
  }

  function sectionToggle(section: 'affiliation' | 'management', label: string) {
    const open = expanded?.partyId === id && expanded.section === section;
    return (
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={styles.sectionToggle}
        onPress={() => setExpanded(open ? null : { partyId: id, section })}>
        <Text style={[styles.section, { color: colors.text }]}>{label}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.screen, { paddingBottom: Math.max(24, insets.bottom + 16) }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => setRevision(revision + 1)} />}
    >
      <Stack.Screen options={{ headerShown: true, title: party?.short_name ?? t('partyRegistry.title', { defaultValue: 'Political parties' }), headerRight: () => <DiscoveryGuideButton sourceScreen="party_profile" topic={expanded?.section} /> }} />
      {loading ? <ActivityIndicator color={colors.primary} /> : failed || !party ? (
        <PartyAction label={t('partyRegistry.retryProfile', { defaultValue: 'Could not load the party. Retry' })}
          onPress={() => setRevision(revision + 1)} />
      ) : (
        <>
          <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{name}</Text>
            {localName && localName !== party.name && <Text style={{ color: colors.textMuted }}>{party.name}</Text>}
            {party.verifiedAt && <Text style={{ color: colors.textMuted }}>{t('partyRegistry.official')}</Text>}
            {latestElection && (
              <Text style={[styles.summaryText, { color: colors.text }]}>
                {t('partyRegistry.profileSummary.' + latestElection.category, { election: electionTitle(latestElection) })}
              </Text>
            )}
            {facts.length === 0 && party.name !== party.short_name && (
              <Text style={{ color: colors.textMuted }}>
                {t('partyRegistry.registryIdentity', { party: name, code: party.short_name })}
              </Text>
            )}
            {facts.length === 0 && party.sourceUrl?.startsWith('https://') && (
              <PartyAction label={t('partyRegistry.source')}
                onPress={() => void Linking.openURL(party.sourceUrl!)} />
            )}
            <PartyAction label={t('common.share')} onPress={() => {
              const url = publicShareUrl('party', party.id);
              share(url ? {
                theme: 'identity', label: t('partyRegistry.title'), title: name ?? party.name,
                context: party.short_name,
                summary: latestElection ? t('partyRegistry.profileSummary.' + latestElection.category, { election: electionTitle(latestElection) }) : undefined,
                url,
              } : undefined);
            }} />
            {officialPage && page && (
              <>
                <Text style={{ color: colors.textMuted }}>{t('partyRegistry.followers', {
                  count: page.followerCount, defaultValue: '{{count}} followers',
                })}</Text>
                {signedIn && <PartyAction
                  disabled={working}
                  label={page.isFollowing ? t('partyRegistry.unfollow', { defaultValue: 'Unfollow Page' }) : t('partyRegistry.follow', { defaultValue: 'Follow Page' })}
                  onPress={() => void perform(() => setPartyPageFollow(officialPage, !page.isFollowing))}
                />}
                {canPublish && <PartyAction
                  label={t('partyRegistry.createAsPage', { defaultValue: 'Create as this Page' })}
                  onPress={() => setCompose(true)}
                />}
              </>
            )}
          </View>

          {elections.length > 0 && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>{t('partyRegistry.electionRecord')}</Text>
              {elections.map((fact) => (
                <View key={`${fact.election}-${fact.year}-${fact.state ?? ''}`}>
                  <Text style={[styles.factHeading, { color: colors.text }]}>{electionTitle(fact)}</Text>
                  {sourceRow(t('partyRegistry.electionCode', { code: fact.eciCode }), fact.sourceUrl, 'code')}
                  {fact.symbol && sourceRow(t('partyRegistry.ballotSymbol', { symbol: fact.symbol }), fact.sourceUrl, 'symbol')}
                  {typeof fact.seatsWon === 'number' && fact.resultsSourceUrl && sourceRow(
                    t('partyRegistry.seatsWon', { seats: fact.seatsWon }), fact.resultsSourceUrl, 'results',
                  )}
                </View>
              ))}
            </View>
          )}
          {history.length > 0 && (
            <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>{t('partyRegistry.historyAndFilings')}</Text>
              {history.map((fact, index) => sourceRow(historyLabel(fact), fact.sourceUrl, fact.kind + index))}
            </View>
          )}

          {controlsUnavailable && (
            <PartyAction
              label={t('partyRegistry.retryControls')}
              onPress={() => setRevision((previous) => previous + 1)}
            />
          )}
          {account && (
            <>
              <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {sectionToggle('affiliation', t('partyRegistry.myDeclaration'))}
                {expanded?.partyId === id && expanded.section === 'affiliation' && <>
                <Text style={{ color: colors.textMuted }}>
                  {hasDeclaration
                    ? t('partyRegistry.savedVisibility', {
                        defaultValue: 'Saved visibility: {{visibility}}',
                        visibility: account.declaration?.is_public
                          ? t('partyRegistry.publicLabel', { defaultValue: 'Public' })
                          : t('partyRegistry.privateLabel', { defaultValue: 'Private' }),
                      })
                    : t('partyRegistry.affiliationHelp', { defaultValue: 'You can declare one party affiliation. Following a Page does not declare an affiliation.' })}
                </Text>
                <View style={styles.toggle}>
                  <Text style={{ color: colors.text, flex: 1 }}>{t('partyRegistry.showPublicly', { defaultValue: 'Show publicly on my profile' })}</Text>
                  <Switch value={visible} onValueChange={setVisible} disabled={working}
                    accessibilityLabel={t('partyRegistry.showPublicly', { defaultValue: 'Show publicly on my profile' })} />
                </View>
                <PartyAction
                  disabled={working}
                  label={hasDeclaration ? t('partyRegistry.saveVisibility', { defaultValue: 'Save visibility' }) : t('partyRegistry.declare', { defaultValue: 'Declare affiliation' })}
                  onPress={() => {
                    const save = () => void perform(() => savePartyDeclaration(id, visible));
                    if (!hasDeclaration && account.declaration) {
                      Alert.alert(t('partyRegistry.replaceTitle', { defaultValue: 'Replace your saved affiliation?' }), undefined, [
                        { text: t('common.cancel', { defaultValue: 'Cancel' }), style: 'cancel' },
                        { text: t('partyRegistry.replace', { defaultValue: 'Replace affiliation' }), onPress: save },
                      ]);
                    } else save();
                  }}
                />
                {hasDeclaration && <PartyAction disabled={working}
                  label={t('partyRegistry.clear', { defaultValue: 'Clear affiliation' })}
                  onPress={() => void perform(clearPartyDeclaration)} />}
                </>}
              </View>

              {(ownClaim || ownsPage || showClaimOption) && <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {sectionToggle('management', t('partyRegistry.authority'))}
                {expanded?.partyId === id && expanded.section === 'management' && <>
                {ownClaim && <Text style={{ color: colors.text }}>{t('partyRegistry.claim.' + ownClaim.status, { defaultValue: ownClaim.status })}</Text>}
                {ownsPage && <Text style={{ color: colors.textMuted }}>
                  {t('partyRegistry.teamHelp', { defaultValue: 'Assign one role to a verified member using their Poligram account ID.' })}
                </Text>}
                {showClaimOption && account.contributorStatus === 'verified' && (
                  <PartyAction label={t('partyRegistry.claimPage')} onPress={() => setClaimForm(true)} />
                )}
                {showClaimOption && account.contributorStatus !== 'verified' && (
                  account.contributorStatus === null || account.contributorStatus === 'rejected' ? (
                    <PartyAction label={t('partyRegistry.verifyToClaim')} onPress={() => setShowVerification(true)} />
                  ) : (
                    <Text style={{ color: colors.textMuted }}>
                      {t(account.contributorStatus === 'pending'
                        ? 'partyRegistry.contributorPending'
                        : 'partyRegistry.contributorAccessUnavailable')}
                    </Text>
                  )
                )}
                {ownsPage && <>
                  {team.map((person) => (
                    <View key={person.user_id} style={styles.team}>
                      <Text selectable style={{ color: colors.text }}>{person.user_id}</Text>
                      <Text style={{ color: colors.textMuted }}>{roleTitle(person.role)}</Text>
                      <PartyAction label={t('partyRegistry.revokeRole', { defaultValue: 'Revoke role' })}
                        disabled={working} onPress={() => void perform(() => updatePartyTeam(id, person.user_id, null))} />
                    </View>
                  ))}
                  <PartyField accessibilityLabel={t('partyRegistry.memberId', { defaultValue: 'Member account ID' })}
                    placeholder={t('partyRegistry.memberId', { defaultValue: 'Member account ID' })}
                    value={member} onChangeText={setMember} autoCapitalize="none" maxLength={36} />
                  <View style={styles.roles}>
                    {roles.map((role) => <PartyAction key={role} label={(selectedRole === role ? '✓ ' : '') + roleTitle(role)}
                      onPress={() => setSelectedRole(role)} />)}
                  </View>
                  <PartyAction label={t('partyRegistry.saveRole', { defaultValue: 'Save team role' })}
                    disabled={working || !validMember || !selectedRole}
                    onPress={() => void perform(async () => {
                      if (!selectedRole) return;
                      await updatePartyTeam(id, memberId, selectedRole);
                      setMember('');
                      setSelectedRole(null);
                    })} />
                </>}
                <Text selectable style={{ color: colors.textMuted }}>
                  {t('partyRegistry.myAccountId', { id: account.accountId })}
                </Text>
                </>}
              </View>}
            </>
          )}
          {!signedIn && <PartyAction label={t('partyRegistry.signIn', { defaultValue: 'Sign in to follow or declare an affiliation' })}
            onPress={() => router.push('/auth/sign-in')} />}
          {officialPage && (
            <PartyPagePosts key={officialPage + ':' + userId} pageId={officialPage} viewerId={signedIn ? userId : undefined} />
          )}
          {officialPage && canPublish && (
            <ComposeSheet
              key={'compose:' + officialPage + ':' + userId}
              visible={compose}
              onClose={() => setCompose(false)}
              publishingPage={{ id: officialPage, name: party.name }}
            />
          )}
          <Modal
            visible={claimForm}
            animationType="slide"
            onRequestClose={() => { if (!working) setClaimForm(false); }}
          >
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ flex: 1, backgroundColor: colors.background }}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[styles.screen, {
                  paddingTop: insets.top + 16,
                  paddingBottom: insets.bottom + 24,
                }]}
              >
                <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
                  {t('partyRegistry.claimPage')}
                </Text>
                <Text style={{ color: colors.textMuted }}>{party.name}</Text>
                <Text style={{ color: colors.textMuted }}>{t('partyRegistry.claimHelp')}</Text>
                <PartyField accessibilityLabel={t('partyRegistry.evidence')}
                  placeholder={t('partyRegistry.evidence')}
                  value={evidence} onChangeText={setEvidence} autoCapitalize="none" autoCorrect={false}
                  keyboardType="url" maxLength={2000} />
                <PartyField accessibilityLabel={t('partyRegistry.summary')}
                  placeholder={t('partyRegistry.summary')}
                  value={summary} onChangeText={setSummary} multiline maxLength={1200} />
                <PartyAction
                  disabled={working || !/^https:\/\/[^\s]+$/i.test(evidence.trim()) || summary.trim().length < 20}
                  label={t('partyRegistry.submitClaim')}
                  onPress={() => void perform(async () => {
                    await submitPartyClaim(id, evidence.trim(), summary.trim());
                    setEvidence('');
                    setSummary('');
                    setClaimForm(false);
                  })}
                />
                <PartyAction disabled={working} label={t('common.cancel')} onPress={() => setClaimForm(false)} />
              </ScrollView>
            </KeyboardAvoidingView>
          </Modal>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 16, paddingBottom: 36, gap: 12 },
  panel: { borderRadius: 16, padding: 16, gap: 12, borderWidth: 1 },
  heading: { fontSize: 25, fontWeight: '800' },
  summaryText: { fontSize: 16, lineHeight: 24 },
  factHeading: { fontSize: 15, fontWeight: '700' },
  section: { flexShrink: 1, fontSize: 18, fontWeight: '700' },
  sectionToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  fact: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  factText: { fontSize: 15, flex: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  team: { gap: 8 },
});
