import { Redirect } from 'expo-router';

export default function DelimitationSimulatorRedirect() {
  return <Redirect href={{ pathname: '/delimitation', params: { tab: 'seats' } }} />;
}
