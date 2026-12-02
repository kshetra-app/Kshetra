import { useTranslation as useScreenTranslation } from 'react-i18next';
import React, { useMemo } from 'react';
import { Alert, Linking, View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { getLocalizedCandidateName, getLocalizedPartyName, requiresVerifiedCandidatePhoto } from '../lib/historicalPodiumStore';
import { getLocalizedDetail } from '../lib/stateTranslations';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { getPartyColor } from '../lib/constants';
import CandidateAvatar from './CandidateAvatar';
import { getStaticPhoto } from '../lib/candidatePhotos';
import { useTheme } from '../lib/theme';
import type { HistoricalResultRow } from '../lib/seedDataLoader';

interface PodiumHistoryCardProps {
  item: HistoricalResultRow;
  isLatest?: boolean;
}

export default function PodiumHistoryCard({ item, isLatest = false }: PodiumHistoryCardProps) {
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const currentLang = i18n.language || 'en';
  const isByElection = item.election_type === 'BYPOLL';
  const sourceUrl = item.result_source_url;

  const localizedNames = useMemo(() => {
    try {
      return item.localized_names_json ? JSON.parse(item.localized_names_json) : null;
    } catch {
      return null;
    }
  }, [item.localized_names_json]);

  const localizedParties = useMemo(() => {
    try {
      return item.localized_parties_json ? JSON.parse(item.localized_parties_json) : null;
    } catch {
      return null;
    }
  }, [item.localized_parties_json]);

  const allowNamePhoto = !requiresVerifiedCandidatePhoto(item.state_code);
  const isGenericCandidate = (name?: string | null) => {
    if (!name) return true;
    const lower = name.trim().toLowerCase();
    return (
      lower.includes('candidate') ||
      lower.includes('runner up') ||
      lower === 'winner' ||
      lower === 'ind' ||
      lower === 'nota' ||
      lower === 'none of the above'
    );
  };

  // Candidate Names
  const cleanWinner = !isGenericCandidate(item.winner_name || item.winner) ? (item.winner_name || item.winner) : '';
  const rawWinnerParty = item.winner_party || item.party || '';
  if (!cleanWinner || !rawWinnerParty.trim()) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, isLatest && styles.latestCard]}>
        <Text style={[styles.year, { color: colors.text }]}>{item.year}</Text>
        <Text style={{ color: colors.textMuted, marginTop: 6 }}>
          {t('constituency.resultUnavailable', { defaultValue: 'Election result data is not available from a connected source.' })}
        </Text>
      </View>
    );
  }
  const locWinner = localizedNames?.winner?.[currentLang];
  const validLocWinner = locWinner && !isGenericCandidate(locWinner) ? locWinner : null;
  const winnerName = validLocWinner || getLocalizedCandidateName(cleanWinner, currentLang) || cleanWinner;

  const rawRu1 = item.first_runner_up_name;
  const cleanRu1 = !isGenericCandidate(rawRu1) ? rawRu1 : null;
  const locRu1 = localizedNames?.ru1?.[currentLang];
  const validLocRu1 = locRu1 && !isGenericCandidate(locRu1) ? locRu1 : null;
  const ru1Name = validLocRu1 || (cleanRu1 ? getLocalizedCandidateName(cleanRu1, currentLang) : null) || cleanRu1 || '';

  const rawRu2 = item.second_runner_up_name;
  const cleanRu2 = !isGenericCandidate(rawRu2) ? rawRu2 : null;
  const locRu2 = localizedNames?.ru2?.[currentLang];
  const validLocRu2 = locRu2 && !isGenericCandidate(locRu2) ? locRu2 : null;
  const ru2Name = validLocRu2 || (cleanRu2 ? getLocalizedCandidateName(cleanRu2, currentLang) : null) || cleanRu2 || null;

  // Parties
  const winnerParty = localizedParties?.winner?.[currentLang] || getLocalizedPartyName(rawWinnerParty, currentLang) || rawWinnerParty;
  const ru1Party = item.first_runner_up_party ? (localizedParties?.ru1?.[currentLang] || getLocalizedPartyName(item.first_runner_up_party, currentLang) || item.first_runner_up_party) : '';
  const ru2Party = item.second_runner_up_party ? (localizedParties?.ru2?.[currentLang] || getLocalizedPartyName(item.second_runner_up_party, currentLang) || item.second_runner_up_party) : '';

  const winnerVotes = item.winner_votes ?? null;
  const ru1Votes = item.first_runner_up_votes ?? null;
  const ru2Votes = item.second_runner_up_votes ?? null;

  const winnerVoteShare = item.winner_vote_share ?? null;
  const ru1VoteShare = item.first_runner_up_vote_share ?? null;
  const ru2VoteShare = item.second_runner_up_vote_share ?? null;

  const margin1 = item.margin_winner_to_runner_up_1 ?? null;

  const hasPodium = Boolean(cleanRu1 && item.first_runner_up_party);
  const hasThirdPlace = Boolean(cleanRu2 && item.second_runner_up_party);
  const handlePressCandidate = (rank: 'W' | 'RU1' | 'RU2') => {
    if (item.ac_no && item.state_code) {
      router.push({
        pathname: '/legislator/[id]',
        params: {
          id: `MLA_${item.state_code}_${item.year}_${item.ac_no}_${rank}`,
          ...(isByElection ? { contestType: 'by-election' } : {}),
        },
      });
    }
  };


  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, isLatest && styles.latestCard]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.year, { color: colors.text }]}>{item.year}</Text>
          {isByElection && (
            <Text style={[styles.validVotes, { color: colors.primary }]}>{t('electionArchive.byElection')}</Text>
          )}
          {item.delimitation_id && (
            <View style={styles.delimBadge}>
              <Text style={styles.delimBadgeText}>
                {item.delimitation_id === '4' ? translateScreenLabel("screenLabels.PodiumHistoryCard.delim2008") : item.delimitation_id === '3' ? translateScreenLabel("screenLabels.PodiumHistoryCard.delim1976") : translateScreenLabel("screenLabels.PodiumHistoryCard.delimValue1", { value1: item.delimitation_id })}
              </Text>
            </View>
          )}
        </View>

        {item.total_valid_votes != null && item.total_valid_votes > 0 ? (
          <Text style={[styles.validVotes, { color: colors.textMuted }]}>
            {item.total_valid_votes.toLocaleString()} {t('common.votes', { defaultValue: 'votes' })}
          </Text>
        ) : null}
      </View>

      {/* Podium Rows */}
      {/* ── 1. WINNER (RANK 1) ── */}
      <Pressable style={({ pressed }) => [styles.podiumRow, styles.winnerRow, { opacity: pressed ? 0.85 : 1 }]} onPress={() => handlePressCandidate('W')}>
        <View style={[styles.medalBadge, styles.goldBadge]}>
          <Text style={styles.goldBadgeText}>{translateScreenLabel("screenLabels.PodiumHistoryCard.label1st")}</Text>
        </View>

        <CandidateAvatar
          name={winnerName}
          party={rawWinnerParty}
          size={36}
          allowUnverifiedFallback={allowNamePhoto}
          photoUrl={item.winner_photo_url || (allowNamePhoto ? getStaticPhoto(winnerName) || getStaticPhoto(cleanWinner) : undefined) || undefined}
        />

        <View style={styles.candInfo}>
          <View style={styles.candNameRow}>
            <Text style={[styles.candName, { color: colors.text }]} numberOfLines={1}>
              {winnerName}
            </Text>
            <Ionicons name="trophy" size={13} color="#F59E0B" />
          </View>
          <View style={styles.partyRow}>
            <View style={[styles.partyDot, { backgroundColor: getPartyColor(rawWinnerParty) }]} />
            <Text style={[styles.partyText, { color: colors.textSecondary }]} numberOfLines={1}>
              {winnerParty}
            </Text>
            {item.winner_education && (
              <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                · {getLocalizedDetail(item.winner_education, currentLang) || item.winner_education}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.voteStats}>
          <Text style={[styles.voteCount, { color: colors.text }]}>
            {winnerVotes != null ? winnerVotes.toLocaleString() : '—'}
          </Text>
          {winnerVoteShare != null && (
            <Text style={[styles.voteShare, { color: '#F59E0B' }]}>{winnerVoteShare}%</Text>
          )}
        </View>
        <Ionicons name="chevron-forward" size={14} color="#F59E0B" style={{ marginLeft: 4 }} />
      </Pressable>

      {/* ── 2. 1ST RUNNER UP (RANK 2) ── */}
      {hasPodium && (
        <Pressable style={({ pressed }) => [styles.podiumRow, { opacity: pressed ? 0.85 : 1 }]} onPress={() => handlePressCandidate('RU1')}>
          <View style={[styles.medalBadge, styles.silverBadge]}>
            <Text style={styles.silverBadgeText}>{translateScreenLabel("screenLabels.PodiumHistoryCard.label2nd")}</Text>
          </View>

          <CandidateAvatar
            name={ru1Name}
            party={item.first_runner_up_party || ''}
            size={32}
            allowUnverifiedFallback={allowNamePhoto}
            photoUrl={item.first_runner_up_photo_url || (allowNamePhoto ? getStaticPhoto(cleanRu1 || ru1Name) : undefined) || undefined}
          />

          <View style={styles.candInfo}>
            <Text style={[styles.candNameSecondary, { color: colors.text }]} numberOfLines={1}>
              {ru1Name}
            </Text>
            <View style={styles.partyRow}>
              <View style={[styles.partyDot, { backgroundColor: getPartyColor(item.first_runner_up_party || '') }]} />
              <Text style={[styles.partyText, { color: colors.textSecondary }]} numberOfLines={1}>
                {ru1Party}
              </Text>
            </View>
          </View>

          <View style={styles.voteStats}>
            <Text style={[styles.voteCountSecondary, { color: colors.textSecondary }]}>
              {ru1Votes != null ? ru1Votes.toLocaleString() : '—'}
            </Text>
            {ru1VoteShare != null && (
              <View style={styles.marginBadge}>
                <Text style={styles.marginBadgeText}>{ru1VoteShare.toFixed(1)}%</Text>
              </View>
            )}
          </View>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} style={{ marginLeft: 4 }} />
        </Pressable>
      )}

      {/* ── 3. 2ND RUNNER UP (RANK 3) ── */}
      {hasThirdPlace && ru2Name && (
        <Pressable style={({ pressed }) => [styles.podiumRow, { opacity: pressed ? 0.85 : 1 }]} onPress={() => handlePressCandidate('RU2')}>
          <View style={[styles.medalBadge, styles.bronzeBadge]}>
            <Text style={styles.bronzeBadgeText}>{translateScreenLabel("screenLabels.PodiumHistoryCard.label3rd")}</Text>
          </View>

          <CandidateAvatar
            name={ru2Name}
            party={item.second_runner_up_party || ''}
            size={32}
            allowUnverifiedFallback={allowNamePhoto}
            photoUrl={item.second_runner_up_photo_url || (allowNamePhoto ? getStaticPhoto(cleanRu2 || ru2Name) || getStaticPhoto(ru2Name) : undefined) || undefined}
          />

          <View style={styles.candInfo}>
            <Text style={[styles.candNameSecondary, { color: colors.text }]} numberOfLines={1}>
              {ru2Name}
            </Text>
            <View style={styles.partyRow}>
              <View style={[styles.partyDot, { backgroundColor: getPartyColor(item.second_runner_up_party || '') }]} />
              <Text style={[styles.partyText, { color: colors.textSecondary }]} numberOfLines={1}>
                {ru2Party}
              </Text>
            </View>
          </View>

          <View style={styles.voteStats}>
            <Text style={[styles.voteCountSecondary, { color: colors.textSecondary }]}>
              {ru2Votes != null ? ru2Votes.toLocaleString() : '—'}
            </Text>
            {ru2VoteShare != null && (
              <View style={[styles.marginBadge, { backgroundColor: '#F3F4F6' }]}>
                <Text style={[styles.marginBadgeText, { color: '#6B7280' }]}>{ru2VoteShare.toFixed(1)}%</Text>
              </View>
            )}
          </View>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} style={{ marginLeft: 4 }} />
        </Pressable>
      )}

      {/* Comparative Vote Share Bar */}
      {winnerVoteShare != null && ru1VoteShare != null && hasPodium && (
        <View style={styles.barContainer}>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.max(0, Math.min(100, winnerVoteShare))}%`, backgroundColor: getPartyColor(rawWinnerParty) }]} />
            <View style={[styles.barFill, { width: `${Math.max(0, Math.min(100, ru1VoteShare))}%`, backgroundColor: getPartyColor(item.first_runner_up_party || '') }]} />
            {ru2VoteShare != null && hasThirdPlace && (
              <View style={[styles.barFill, { width: `${Math.max(0, Math.min(100, ru2VoteShare))}%`, backgroundColor: getPartyColor(item.second_runner_up_party || '') }]} />
            )}
          </View>
        </View>
      )}
      {sourceUrl && /^https:\/\//i.test(sourceUrl) && (
        <Pressable accessibilityRole="link" style={styles.sourceLink} onPress={() => {
          void Linking.openURL(sourceUrl).catch(() => Alert.alert(t('common.error')));
        }}>
          <Text style={{ color: colors.primary }}>{t('electionArchive.officialDocument')} ↗</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  latestCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  year: {
    fontSize: 16,
    fontWeight: '800',
  },
  delimBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  delimBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6B7280',
  },
  validVotes: {
    fontSize: 11,
    fontWeight: '500',
  },
  sourceLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 8,
  },
  winnerRow: {
    backgroundColor: '#FEF3C720',
    borderRadius: 8,
    paddingHorizontal: 6,
    marginHorizontal: -4,
  },
  medalBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  goldBadge: {
    backgroundColor: '#FEF3C7',
  },
  goldBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  silverBadge: {
    backgroundColor: '#F1F5F9',
  },
  silverBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  bronzeBadge: {
    backgroundColor: '#FFF7ED',
  },
  bronzeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9A3412',
  },
  candInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
    justifyContent: 'center',
  },
  candNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 0,
  },
  candName: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
    includeFontPadding: false,
  },
  candNameSecondary: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
    includeFontPadding: false,
  },
  partyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  partyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  partyText: {
    fontSize: 11,
    fontWeight: '500',
    flexShrink: 1,
    includeFontPadding: false,
  },
  metaText: {
    fontSize: 10,
    flexShrink: 1,
    includeFontPadding: false,
  },
  voteStats: {
    alignItems: 'flex-end',
    flexShrink: 0,
    minWidth: 68,
  },
  voteCount: {
    fontSize: 13,
    fontWeight: '700',
    includeFontPadding: false,
  },
  voteCountSecondary: {
    fontSize: 12,
    fontWeight: '500',
    includeFontPadding: false,
  },
  voteShare: {
    fontSize: 10,
    fontWeight: '700',
    includeFontPadding: false,
  },
  marginBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 2,
  },
  marginBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#DC2626',
    includeFontPadding: false,
  },
  barContainer: {
    marginTop: 6,
    paddingTop: 4,
  },
  barTrack: {
    flexDirection: 'row',
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
  },
});
