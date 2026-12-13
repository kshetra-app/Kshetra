import { useTranslation } from 'react-i18next';
import { ShareCardPreview } from './ShareCardPreview';
import { publicShareUrl, sharePlace } from '../lib/shareContent';

interface ElectoralShareData {
  id: string;
  title: string;
  stateCode: string;
  subtitle?: string;
  year?: number | null;
  contest?: string;
  winnerParty?: string;
  photoUrl?: string | null;
  criminalCases?: number | null;
  totalAssets?: number | null;
  totalLiabilities?: number | null;
  sourceUrl?: string | null;
}

export default function ShareableCardModal({ visible, onClose, data }: {
  visible: boolean;
  onClose: () => void;
  data: ElectoralShareData;
}) {
  const { t, i18n } = useTranslation();
  const url = publicShareUrl('legislator', data.id, data.contest);
  if (!visible || !url) return null;

  const format = new Intl.NumberFormat(i18n.language);
  const money = new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const facts: { label: string; value: string }[] = [];
  const byline = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');
  if (data.sourceUrl && data.year) {
    if (data.totalAssets != null) facts.push({ label: t('affidavit.totalAssets', { defaultValue: 'Declared assets' }), value: money.format(data.totalAssets) });
    if (data.totalLiabilities != null) facts.push({ label: t('affidavit.liabilities'), value: money.format(data.totalLiabilities) });
    if (data.criminalCases != null) facts.push({ label: t('parliament.declaredCases'), value: format.format(data.criminalCases) });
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
    label: data.year ? t('constituency.electionResult', { year: data.year }) : t('profile.title'),
    title: data.title,
    context: byline(sharePlace(data.stateCode, i18n.language, data.subtitle), data.winnerParty),
    facts,
    image: data.photoUrl,
    source,
    sourceUrl,
    url,
  }} />;
}
