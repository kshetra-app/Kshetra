import { Redirect, useLocalSearchParams } from 'expo-router';

export default function DelimitationStateRedirect() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: '/delimitation', params: { tab: 'seats', state: code } }} />;
}
