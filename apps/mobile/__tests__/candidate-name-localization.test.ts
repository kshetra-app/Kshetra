import { getLocalizedCandidateName } from '../lib/historicalPodiumStore';

describe('candidate name display', () => {
  it('shows the official Asifabad spelling in Telugu on lists and profiles', () => {
    const candidate = { name: 'Kova Laxmi', party: 'BRS', localizedNames: { te: 'కోవ లxమి' } };
    expect(getLocalizedCandidateName(candidate, 'te-IN')).toBe('కోవ లక్ష్మి');
    expect(getLocalizedCandidateName(candidate.name, 'te')).toBe('కోవ లక్ష్మి');
    expect(getLocalizedCandidateName(candidate, 'en')).toBe(candidate.name);
  });

  it('retains a complete regional name and replaces an incomplete one from the source name', () => {
    const candidate = { name: 'Azmera Athma Rao', party: 'BJP' };
    const supplied = getLocalizedCandidateName(
      { ...candidate, localizedNames: { te: 'అజ్మీరా ఆత్మారావు' } },
      'te',
    );
    expect(supplied).toBe('అజ్మీరా ఆత్మారావు');

    const repaired = getLocalizedCandidateName(
      { ...candidate, localizedNames: { te: 'అzమేర అఠమ రావు' } },
      'te',
    );
    expect(repaired).toMatch(/[\u0C00-\u0C7F]/);
    expect(repaired).not.toMatch(/[a-z]/i);
  });

  it('repairs unsupported Latin letters in each supported regional script', () => {
    const languages = ['te', 'hi', 'kn', 'ta', 'mr', 'bn', 'gu', 'ml', 'pa', 'or', 'as', 'ne'];
    const name = 'C. Qasim Azmera Laxmi';
    const localizedNames = Object.fromEntries(languages.map((lang) => [lang, 'కోవ లxమి']));
    for (const language of languages) {
      const spelling = getLocalizedCandidateName({ name, party: '', localizedNames }, language);
      expect(spelling).not.toMatch(/[a-z]/i);
      expect(spelling).toMatch(/\p{L}/u);
    }
  });
});
