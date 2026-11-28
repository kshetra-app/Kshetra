import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceMenu, CompactToolbar, type ChoiceOption } from './CompactToolbar';

export type ConstituencyTab =
  | 'overview'
  | 'issues'
  | 'pulse'
  | 'news'
  | 'history'
  | 'xray'
  | 'results'
  | 'affidavits'
  | 'demographics';

interface ConstituencyTabBarProps {
  activeTab: ConstituencyTab;
  onTabChange: (tab: ConstituencyTab) => void;
  issueBadge?: number;
  newsBadge?: number;
  children?: ReactNode;
}

export default function ConstituencyTabBar({
  activeTab,
  onTabChange,
  issueBadge,
  newsBadge,
  children,
}: ConstituencyTabBarProps) {
  const { t } = useTranslation();
  const selected =
    activeTab === 'results' || activeTab === 'history'
      ? 'overview'
      : activeTab === 'affidavits'
        ? 'xray'
        : activeTab;
  const options: ChoiceOption<ConstituencyTab>[] = [
    { value: 'overview', label: t('constituencyTabBar.results'), icon: 'trophy-outline' },
    {
      value: 'issues',
      label: t('constituencyTabBar.issues'),
      icon: 'alert-circle-outline',
      detail: issueBadge ? String(issueBadge) : undefined,
    },
    {
      value: 'news',
      label: t('constituencyTabBar.news'),
      icon: 'newspaper-outline',
      detail: newsBadge ? String(newsBadge) : undefined,
    },
    { value: 'xray', label: t('constituencyTabBar.affidavits'), icon: 'document-text-outline' },
    { value: 'demographics', label: t('constituencyTabBar.demographics'), icon: 'people-outline' },
  ];
  return (
    <CompactToolbar>
      <ChoiceMenu
        label={t('constituency.viewFullConstituencyData')}
        options={options}
        value={selected}
        onChange={onTabChange}
      />
      {children}
    </CompactToolbar>
  );
}
