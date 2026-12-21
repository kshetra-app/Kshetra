import { useJournalistStore } from '../stores/journalist';
jest.mock('../lib/environment', () => ({ IS_LIVE_ENVIRONMENT: true }));

test('live newsroom starts without samples and excludes drafts from every published list', () => {
 const get=useJournalistStore.getState;
 expect(get().articles).toEqual([]);
 expect(get().journalists).toEqual([]);
 expect(get().factChecks).toEqual([]);
 expect(get().breakingNews).toEqual([]);
 get().createArticle({id:'report',authorId:'author',headline:'Draft'});
 expect(get().getPublishedArticles()).toEqual([]);
 expect(get().getArticlesByAuthor('author')).toEqual([]);
 get().publishArticle('report');
 expect(get().getPublishedArticles().map(a=>a.id)).toEqual(['report']);
 expect(get().getArticlesByAuthor('other')).toEqual([]);
 get().updateArticleStatus('report','draft');
 expect(get().getPublishedArticles()).toEqual([]);
 expect(get().getArticlesByAuthor('author')).toEqual([]);
});
