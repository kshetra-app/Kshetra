import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STATES } from '@kshetra/shared';
import { useActiveStateStore } from '../stores/activeState';
import { useFeedStore } from '../stores/feed';
import { useCommunityGeography } from '../lib/useCommunityGeography';
import { getLocalizedStateName } from '../lib/seedTranslations';
import { getLocalizedConstituencyName } from '../lib/stateTranslations';
import { ChoiceMenu, type ChoiceOption } from './CompactToolbar';
import ConstituencySelectorSheet from './ConstituencySelectorSheet';

export default function CommunityGeographySelector() {
  const { t, i18n } = useTranslation();
  const { stateCode, scope, constituency } = useCommunityGeography();
  const setStateCode = useActiveStateStore((state) => state.setStateCode);
  const setScope = useFeedStore((state) => state.setScopeFilter);
  const setConstituency = useFeedStore((state) => state.setSelectedConstituency);
  const [choosingConstituency, setChoosingConstituency] = useState(false);

  const stateLabel = (code: string, name: string) => getLocalizedStateName(code, i18n.language, name);
  const stateName = stateLabel(stateCode, STATES[stateCode]?.name ?? stateCode);
  const localLabel = constituency
    ? getLocalizedConstituencyName(constituency.acNo, stateCode, constituency.name, i18n.language)
    : t('common.scopes.myConstituency');
  const localOption: ChoiceOption<string> = { value: 'constituency', label: localLabel, icon: 'location-outline' };
  const options: ChoiceOption<string>[] = [
    { value: 'national', label: t('common.scopes.allIndia'), icon: 'globe-outline' },
    ...(stateCode === 'IN' ? [] : [localOption]),
    ...Object.values(STATES).map((state): ChoiceOption<string> => ({
      value: state.code,
      label: stateLabel(state.code, state.name),
      icon: 'map-outline',
    })),
  ];

  const selectLocation = (value: string) => {
    if (value === 'constituency') {
      setChoosingConstituency(true);
    } else if (value === 'national') {
      setScope('national');
    } else {
      setScope('state');
      setStateCode(value);
    }
  };

  return (
    <>
      <ChoiceMenu
        label={t('feed.selectRegion')}
        value={scope === 'state' ? stateCode : scope}
        onChange={selectLocation}
        selected={scope !== 'national'}
        options={options}
        searchable
      />
      {choosingConstituency && (
        <ConstituencySelectorSheet
          visible
          stateCode={stateCode}
          stateName={stateName}
          selectedAcNo={constituency?.acNo}
          allowSetHome={false}
          onClose={() => setChoosingConstituency(false)}
          onSelect={({ id, name }) => {
            setConstituency({ id, name });
            setScope('constituency');
          }}
        />
      )}
    </>
  );
}
