import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, TextInput } from './ControlTour';
import { API_BASE_URL } from '../lib/constants';
import { useTheme } from '../lib/theme';

type Seat = {
  state: string;
  number: number;
  name: string;
  page: number;
  source: number;
  unopposed?: boolean;
  candidates: { name: string; party: string; votes: number | null }[];
};
type Results = { year: number; years: number[]; sources: string[]; seats: Seat[] };

export function LokSabhaResults() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [year, setYear] = useState(2024);
  const [result, setResult] = useState<Results>();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 25000);
    fetch(`${API_BASE_URL}/api/v1/elections/lok-sabha/${year}/results`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data: Results = await response.json();
        if (data.year !== year || !data.seats.length || !data.years.includes(year)) throw new Error();
        if (active) setResult(data);
      })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [year, retry]);
  const seats = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/);
    return result?.seats.filter((s) => {
      const text = [s.state, s.name, ...s.candidates.flatMap((c) => [c.name, c.party])].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    }) ?? [];
  }, [query, result]);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.controls}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {result?.years.map((value) => (
            <Pressable key={value} accessibilityRole="button" accessibilityState={{selected: value === year}}
              style={[styles.chip, { borderColor: value === year ? colors.primary : colors.border }]}
              onPress={() => { if (value !== year) { setFailed(false); setYear(value); } }}>
              <Text style={{color: value === year ? colors.primary : colors.text}}>{value}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <TextInput value={query} onChangeText={setQuery} placeholder={t('parliament.searchLokSabhaByMember')}
          placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, borderColor: colors.border }]} />
      </View>
      {failed ? (
        <Pressable style={styles.card} onPress={() => {setFailed(false);setRetry((n) => n+1);}}>
          <Text style={{color: colors.primary}}>{t('electionArchive.retry')}</Text>
        </Pressable>
      ) : result?.year !== year ? <ActivityIndicator color={colors.primary}/> : (
        <FlatList key={year} data={seats} keyboardShouldPersistTaps="handled"
          keyExtractor={(s) => JSON.stringify([year,s.state,s.number])}
          ListEmptyComponent={<Text style={[styles.card,{color:colors.textSecondary}]}>{t('common.noResults')}</Text>}
          renderItem={({item}) => (
            <View style={[styles.card,{borderColor:colors.border}]}>
              <Text style={{color:colors.textSecondary}}>{year} · {item.state} · #{item.number}</Text>
              <Text style={{fontWeight:'700',fontSize:18,color:colors.text}}>{item.name}</Text>
              {item.candidates.map((person, i) => (
                <View key={i} style={styles.line}>
                  <Text style={{flex:1,color:colors.text,fontWeight:i===0?'700':'400'}}>{i+1}. {person.name} · {person.party}</Text>
                  <Text style={{color:colors.textSecondary, maxWidth:'44%'}}>{item.unopposed ? t('electionArchive.unopposed') : person.votes?.toLocaleString(i18n.language === 'en' ? 'en-IN' : i18n.language)+' '+t('common.votes')}</Text>
                </View>
              ))}
              <Pressable accessibilityRole="link" style={styles.link} onPress={() => {
                const url=result.sources[item.source];
                if (!url?.startsWith('https://www.eci.gov.in/')) return Alert.alert(t('common.error'));
                void Linking.openURL(url+'#page='+item.page).catch(() => Alert.alert(t('common.error')));
              }}>
                <Text style={{color:colors.primary}}>{t('electionArchive.report')} {item.page} ↗</Text>
              </Pressable>
            </View>
          )} />
      )}
    </View>
  );
}
const styles=StyleSheet.create({
  controls:{paddingHorizontal:16,gap:10,paddingBottom:8},
  chip:{borderWidth:1,borderRadius:14,paddingHorizontal:14,minHeight:44,justifyContent:'center',marginRight:8},
  input:{borderWidth:1,borderRadius:10,paddingHorizontal:12,minHeight:44},
  card:{paddingHorizontal:16,paddingTop:14,gap:8,borderBottomWidth:StyleSheet.hairlineWidth},
  line:{flexDirection:'row',gap:8,alignItems:'center'},
  link:{justifyContent:'center',minHeight:44},
});
