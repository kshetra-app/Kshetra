/**
 * Verification Test Battery: Mobile Strangler Class B Endpoints 29-56
 * Verifies that all 28 remaining Class B client write methods are mediated via Fastify
 * Criterion: CRIT-H04-02 (W021.5-H-04)
 */

import ts from 'typescript';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('--- TEST BATTERY: Mobile Strangler Class B Endpoints 29-56 (CRIT-H04-02) ---');

const servicePath = path.resolve(process.cwd(), 'apps/mobile/lib/supabaseDataService.ts');
assert(fs.existsSync(servicePath), 'apps/mobile/lib/supabaseDataService.ts must exist');

// Follow the production call through typed endpoints. A string in a comment
// or an adjacent function must not satisfy a route assertion.
function parse(file) {
  return ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
}
const service = parse(servicePath);
const lib = 'apps/mobile/lib/';
const client = parse(lib + 'api/client.ts');
function nodes(root, predicate) {
  const found = [];
  function visit(node) {
    if (predicate(node)) found.push(node);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return found;
}
function implementation(file, name) {
  const matches = nodes(file, n => (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n))
    && n.name?.getText() === name && n.body);
  assert.equal(matches.length, 1, 'Expected one implementation for ' + name);
  return matches[0].body;
}
const calls = body => nodes(body, ts.isCallExpression);
const callsNamed = (body, name) => calls(body).some(c => c.expression.getText() === name);
assert(callsNamed(client, 'injectTracingHeaders'));
assert(parse(lib + 'api/interceptors/correlation.ts').getText().includes("'x-request-id': requestId"));

const delegates = {
  completeModule: 'aspirant.completeModule',
  joinChallenge: 'aspirant.joinChallenge',
  endorseAspirant: 'aspirant.endorseAspirant',
  registerPushToken: 'notifications.registerToken',
  followUser: 'users.followUser',
  unfollowUser: 'users.unfollowUser',
  addShortComment: 'shorts.addComment',
};

const classBMethods29to56 = [
  { num: 29, name: 'completeModule', route: '/api/v1/aspirant/modules/:id/complete', method: 'POST' },
  { num: 30, name: 'joinChallenge', route: '/api/v1/aspirant/challenges/:id/join', method: 'POST' },
  { num: 31, name: 'endorseAspirant', route: '/api/v1/aspirant/:id/endorse', method: 'POST' },
  { num: 32, name: 'submitKYC', route: '/api/v1/contributor/kyc', method: 'POST' },
  { num: 33, name: 'insertActionFingerprint', route: '/api/v1/contributor/fingerprint', method: 'POST' },
  { num: 34, name: 'upsertContributorDevice', route: '/api/v1/contributor/devices', method: 'POST' },
  { num: 35, name: 'markNotificationRead', route: '/api/v1/notifications/read', method: 'PATCH' },
  { num: 36, name: 'markAllNotificationsRead', route: '/api/v1/notifications/read', method: 'PATCH' },
  { num: 37, name: 'registerPushToken', route: '/api/v1/notifications/register-token', method: 'POST' },
  { num: 38, name: 'followUser', route: '/api/v1/users/:id/follow', method: 'POST' },
  { num: 39, name: 'unfollowUser', route: '/api/v1/users/:id/follow', method: 'DELETE' },
  { num: 40, name: 'submitContentReport', route: '/api/v1/moderation/report', method: 'POST' },
  { num: 41, name: 'recordSession', route: '/api/v1/analytics/sessions', method: 'POST' },
  { num: 42, name: 'endSession', route: '/api/v1/analytics/sessions', method: 'POST' },
  { num: 43, name: 'incrementShortView', route: '/api/v1/shorts/:id/view', method: 'POST' },
  { num: 44, name: 'addShortComment', route: '/api/v1/shorts/:id/comments', method: 'POST' },
  { num: 45, name: 'createLiveEvent', route: '/api/v1/lmx/live', method: 'POST' },
  { num: 46, name: 'updateLiveEvent', route: '/api/v1/lmx/live/:id/moderate', method: 'POST' },
  { num: 47, name: 'endLiveEvent', route: '/api/v1/lmx/live/:id/end', method: 'POST' },
  { num: 48, name: 'dispatchDepartmentAlert', route: '/api/v1/lmx/alerts', method: 'POST' },
  { num: 49, name: 'acknowledgeDepartmentAlert', route: '/api/v1/lmx/alerts/:id/acknowledge', method: 'POST' },
  { num: 50, name: 'createContentAlert', route: '/api/v1/lmx/alerts/content', method: 'POST' },
  { num: 51, name: 'acknowledgeContentAlert', route: '/api/v1/lmx/alerts/content/:id/acknowledge', method: 'POST' },
  { num: 52, name: 'updateReporterCredibility', route: '/api/v1/lmx/credibility', method: 'POST' },
  { num: 53, name: 'addDistributionDestination', route: '/api/v1/lmx/distribution/destinations', method: 'POST' },
  { num: 54, name: 'logModerationEvent', route: '/api/v1/lmx/moderation-events', method: 'POST' },
  { num: 55, name: 'incrementViewerCount', route: '/api/v1/lmx/live/:id/viewers', method: 'POST' },
  { num: 56, name: 'markConversationMessagesRead', route: '/api/v1/dm/messages/read', method: 'POST' },
];

assert.equal(classBMethods29to56.length, 28);
let passedChecks = 0;
for (const { name, method, route, num } of classBMethods29to56) {
  const entry = name === 'registerPushToken'
    ? implementation(parse(lib + 'usePushNotifications.ts'), 'usePushNotifications')
    : implementation(service, name);
  let body = entry;
  const delegate = delegates[name];
  if (delegate) {
    assert(callsNamed(entry, 'apiClient.' + delegate), name + ' must invoke ' + delegate);
    const [file, member] = delegate.split('.');
    body = implementation(parse(lib + 'api/endpoints/' + file + '.ts'), member);
    assert.match(body.getText(), /authPolicy:\s*'authenticated'/, name);
  }
  for (const block of new Set([entry, body])) {
    for (const call of calls(block)) {
      assert.doesNotMatch(call.expression.getText(), /supabase\s*\.\s*from\([\s\S]*\.\s*(insert|update|delete|upsert)$/, name);
    }
  }
  const transport = delegate ? 'this.client.' : 'apiClient.';
  const request = calls(body).find(call => {
    const fn = call.expression.getText();
    const arg = call.arguments[0];
    if (!arg || !(ts.isStringLiteralLike(arg) || ts.isTemplateExpression(arg))) return false;
    const url = arg.getText().slice(1, -1);
    const expected = (fn === 'fetch' ? '${API_BASE_URL}' : '') + route;
    if (url.replace(/\$\{(?:encodeURIComponent\()?\w+Id\)?\}/g, ':id') !== expected) return false;
    return fn === 'fetch' || fn === transport + 'request' || fn === transport + method.toLowerCase();
  });
  assert(request, name + ' must call ' + method + ' ' + route);
  const fn = request.expression.getText();
  if (fn === 'fetch' || fn === transport + 'request') {
    const options = request.arguments[1];
    assert(options && ts.isObjectLiteralExpression(options), name);
    const verb = options.properties.find(prop => prop.name?.getText() === 'method');
    assert.equal(verb?.initializer?.text, method, name);
    if (fn === 'fetch') assert(callsNamed(options, 'telemetry.getTracingHeaders'), name);
  }
  passedChecks++;
  console.log(`[PASS] Method ${num} (${name}) -> ${method} ${route} [Mediated]`);
}

// Check Fastify Route Registration Integrity
const serverPath = path.resolve(process.cwd(), 'apps/api/src/server.ts');
const server = parse(serverPath);
const registrations = calls(server).filter(call => call.expression.getText() === 'app.register');

const requiredRoutes = [
  'aspirantRoutes',
  'contributorRoutes',
  'userRoutes',
  'analyticsRoutes',
  'shortsRoutes',
  'notificationRoutes',
  'dmRoutes',
  'lmxRoutes',
  'moderationRoutes',
];

for (const r of requiredRoutes) {
  assert(
    registrations.some(call => call.arguments[0]?.getText() === r),
    `apps/api/src/server.ts must import and register ${r}`
  );
  console.log(`[PASS] Fastify server registers ${r}`);
}

console.log(`\nALL ${passedChecks}/28 CLASS B METHODS (29-56) CONFIRMED MEDIATED VIA FASTIFY!`);
console.log('CRIT-H04-02 VERIFICATION SUCCESSFUL.');
