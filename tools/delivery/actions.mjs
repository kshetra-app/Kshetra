import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

// Only inspect syntax. Never load or execute the application or its event handlers.
export function inventory(config) {
  if (!config.controls) return [];
  const ts = createRequire(path.resolve('delivery.json'))('typescript');
  const cache = new Map(),
    found = new Map();
  const root = fs.realpathSync(config.controls);
  if (!root.startsWith(fs.realpathSync('.') + path.sep))
    throw Error('Control root outside workspace');
  function visit(file, id, seen) {
    const full = fs.realpathSync(file);
    if (!full.startsWith(root + path.sep)) throw Error('Control file outside source root');
    if (seen.has(full)) return;
    seen.add(full);
    const p = path.relative('.', full).split(path.sep).join('/');
    if (!cache.has(p)) {
      const source = ts.createSourceFile(
        p,
        fs.readFileSync(full, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      if (source.parseDiagnostics.length) throw Error('Cannot read ' + p);
      const imports = [],
        events = [],
        counts = new Map();
      function inspect(n) {
        if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly) {
          const name = n.moduleSpecifier.text;
          if (name.startsWith('.') || name.startsWith('@/')) {
            const target = name.startsWith('@/')
              ? path.join(root, name.slice(2))
              : path.resolve(path.dirname(full), name);
            const dep = [target + '.tsx', path.join(target, 'index.tsx')].find((f) =>
              fs.existsSync(f),
            );
            if (dep) imports.push(dep);
          }
        }
        if (ts.isJsxAttribute(n)) {
          const event = n.name.getText(source);
          if (
            /^on[A-Z]/.test(event) &&
            !/^(onLayout|onContentSizeChange|onScroll|onLoad|onError|onReady|onPlaybackStatusUpdate)$/.test(
              event,
            )
          ) {
            const tag = n.parent.parent.tagName.getText(source);
            const line = source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1;
            const signature = [
              p,
              tag,
              event,
              n.initializer?.getText(source).replace(/\s+/g, ' '),
            ].join('|');
            const count = (counts.get(signature) || 0) + 1;
            counts.set(signature, count);
            const key = createHash('sha256')
              .update(signature + '|' + count)
              .digest('hex')
              .slice(0, 16);
            const scenario = /Delete|Remove|Submit|Save|Publish|Send|Confirm|Upload/.test(event)
              ? 'Cancel first. Submit once, retry and verify persistence without duplicates.'
              : /Change|Select|Filter|Search|Input/.test(event)
                ? 'Change and clear the value. Check empty, invalid and translated input and result order.'
                : /Back|Dismiss|Close|Cancel/.test(event)
                  ? 'Return to the originating view with filters, draft and scroll intact.'
                  : 'Activate and return. Check denied, offline and repeated actions for unintended effects.';
            events.push({ key, p, tag, event, line, scenario });
          }
        }
        ts.forEachChild(n, inspect);
      }
      inspect(source);
      cache.set(p, { events, imports });
    }
    const { events, imports } = cache.get(p);
    for (const event of events) {
      if (!found.has(event.key)) found.set(event.key, { ...event, journeys: [] });
      found.get(event.key).journeys.push(id);
    }
    for (const dep of imports) visit(dep, id, seen);
  }
  for (const j of config.journeys) {
    const seen = new Set();
    for (const p of j.screens) visit(p, j.id, seen);
  }
  return [...found.values()];
}
