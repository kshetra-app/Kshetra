import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Keyboard,
} from 'react-native';
import { Pressable, TextInput } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getPartyColor } from '../lib/constants';
import type { UnifiedConstituency } from '../lib/stateDataAdapter';

interface MapSearchProps {
  constituencies: UnifiedConstituency[];
  onSelect: (acNo: number, name: string, district: string) => void;
  onClose: () => void;
}

export default function MapSearch({ constituencies, onSelect, onClose }: MapSearchProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, []);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return constituencies
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.district.toLowerCase().includes(q) ||
          c.winnerName.toLowerCase().includes(q) ||
          c.winnerParty.toLowerCase().includes(q) ||
          String(c.acNo).includes(q),
      )
      .slice(0, 15);
  }, [query, constituencies]);

  const handleSelect = useCallback(
    (item: UnifiedConstituency) => {
      Keyboard.dismiss();
      onSelect(item.acNo, item.name, item.district);
    },
    [onSelect],
  );

  return (
    <View style={styles.overlay}>
      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color="#6B7280" />
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder={t('mapSearch.placeholder')}
          placeholderTextColor="#4B5563"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={() => Keyboard.dismiss()}
          blurOnSubmit={false}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color="#6B7280" />
          </Pressable>
        )}
        <Pressable onPress={onClose} style={styles.closeButton} hitSlop={8}>
          <Text style={styles.closeText}>{t('mapSearch.cancel')}</Text>
        </Pressable>
      </View>

      {results.length > 0 && (
        <View style={styles.resultsList}>
          <FlatList
            data={results}
            keyExtractor={(item) => String(item.acNo)}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            renderItem={({ item }) => {
              const winnerName = item.winnerName?.trim();
              const winnerParty = item.winnerParty?.trim();
              const resultDetails = winnerName
                ? `${winnerName}${winnerParty ? ` (${winnerParty})` : ''}`
                : winnerParty
                  ? `Party ${winnerParty}`
                  : '';
              const resultMeta = [`AC #${item.acNo}`, item.district?.trim(), resultDetails]
                .filter(Boolean)
                .join(' · ');

              return (
                <Pressable
                  style={styles.resultItem}
                  onPress={() => handleSelect(item)}
                >
                  <View
                    style={[
                      styles.partyDot,
                      { backgroundColor: getPartyColor(winnerParty ?? '') },
                    ]}
                  />
                  <View style={styles.resultText}>
                    <Text style={styles.resultName}>{item.name}</Text>
                    <Text style={styles.resultMeta}>{resultMeta}</Text>
                  </View>
                  <Ionicons name="navigate" size={16} color="#4F8EF7" />
                </Pressable>
              );
            }}
          />
        </View>
      )}

      {query.trim().length > 0 && results.length === 0 && (
        <View style={styles.noResults}>
          <Ionicons name="search" size={24} color="#374151" />
          <Text style={styles.noResultsText}>{t('mapSearch.noResults')}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 10, 26, 0.95)',
    // This overlay must cover the map's filters and floating controls while
    // results are open; those siblings use higher stacking levels.
    zIndex: 10000,
    elevation: 10000,
    paddingTop: 56,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    height: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#FFFFFF',
    height: 48,
  },
  closeButton: {
    marginLeft: 4,
  },
  closeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4F8EF7',
  },
  resultsList: {
    marginTop: 8,
    marginHorizontal: 16,
    backgroundColor: '#111827',
    borderRadius: 12,
    maxHeight: 400,
    overflow: 'hidden',
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#1F2937',
  },
  partyDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  resultText: {
    flex: 1,
  },
  resultName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  resultMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  noResults: {
    alignItems: 'center',
    marginTop: 40,
  },
  noResultsText: {
    fontSize: 14,
    color: '#4B5563',
    fontWeight: '600',
  },
});
