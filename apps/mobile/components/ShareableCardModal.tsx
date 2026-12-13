import { useTranslation } from 'react-i18next';
import { ShareCardPreview } from './ShareCardPreview';
import { publicShareUrl, sharePlace } from '../lib/shareContent';

interface ElectoralShareData {
  type: 'constituency' | 'legislator';
  id: string;
  title: string;
  stateCode: string;
  district?: string;
  subtitle?: string;
  year?: number | null;
  contest?: string;
  winnerName?: string;
  winnerParty?: string;
  winnerVotes?: number;
  runnerUpName?: string;
  runnerUpVotes?: number;
  margin?: number;
  photoUrl?: string | null;
  criminalCases?: number | null;
  totalAssets?: number | null;
  sourceUrl?: string | null;
}

export default function ShareableCardModal({ visible, onClose, data }: {
  visible: boolean;
  onClose: () => void;
  data: ElectoralShareData;
}) {
  const { t, i18n } = useTranslation();
  const url = publicShareUrl(data.type, data.id, data.contest);
  if (!visible || !url) return null;

  const format = new Intl.NumberFormat(i18n.language);
  const money = new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const facts: { label: string; value: string }[] = [];
  const votes = (count?: number) => count == null ? undefined : t('screenLabels.BroadcastPollCard.value1Votes', { value1: format.format(count) });
  const byline = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');
  if (data.type === 'constituency') {
    if (data.winnerName) facts.push({
      label: t('screenLabels.ShareableCardModal.winner'),
      value: byline(data.winnerName, data.winnerParty, votes(data.winnerVotes)),
    });
    if (data.runnerUpName) facts.push({
      label: t('screenLabels.ShareableCardModal.runnerUp'),
      value: byline(data.runnerUpName, votes(data.runnerUpVotes)),
    });
    if (data.margin != null) facts.push({ label: t('screenLabels.ShareableCardModal.margin'), value: votes(data.margin) ?? '' });
  } else if (data.sourceUrl && data.year) {
    if (data.totalAssets != null) facts.push({ label: t('affidavit.totalAssets', { defaultValue: 'Declared assets' }), value: money.format(data.totalAssets) });
    if (data.criminalCases != null) facts.push({ label: t('transparency.declaredCases', { defaultValue: 'Declared cases' }), value: format.format(data.criminalCases) });
  }
  let source: string | undefined;
  let sourceUrl: string | undefined;
  try {
    if (data.sourceUrl) {
      const citation = new URL(data.sourceUrl);
      if (/^https?:$/.test(citation.protocol) && !citation.username && !citation.password) {
        source = citation.hostname;
        sourceUrl = citation.href;
      }
    }
  } catch {}

  return <ShareCardPreview onClose={onClose} card={{
    theme: 'election',
    label: data.type === 'constituency' && data.year ? t('constituency.electionResult', { year: data.year }) : t(data.type === 'constituency' ? 'tabs.explore' : 'profile.title'),
    title: data.title,
    context: byline(sharePlace(data.stateCode, i18n.language, data.subtitle ?? data.district), data.type === 'legislator' ? data.winnerParty : undefined, data.type === 'legislator' && data.year ? format.format(data.year) : undefined),
    facts,
    image: data.photoUrl,
    source,
    sourceUrl,
    url,
  }} />;
}
