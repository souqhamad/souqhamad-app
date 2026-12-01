const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const ts = require('typescript');

function load(file, imports) {
  const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const jsx = (type, props) => ({ type, props });
  const modules = { ...imports, 'react/jsx-runtime': { jsx, jsxs: jsx } };
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    assert.ok(Object.hasOwn(modules, name), `Unexpected rendering dependency: ${name}`);
    return modules[name];
  } });
  return module.exports;
}

function renderTab(platform, name) {
  const native = { View: 'View', Platform: { OS: platform }, StyleSheet: { create: value => value } };
  const sceneModule = load('features/navigation/scene-blur.tsx', {
    'react-native': native,
    'expo-blur': { BlurTargetView: 'BlurTarget' },
  });
  const { default: TabLayout } = load('app/(tabs)/_layout.tsx', {
    'expo-router': { Tabs: { Screen: 'Screen' }, usePathname: () => '/' },
    react: { createRef: () => ({ current: null }), useState: initial => [initial()] },
    'react-native': native,
    '../../features/navigation/bottom-navigation': { BottomNavigation: 'BottomNavigation' },
    '../../features/navigation/hamad-bubble': { HamadBubble: 'HamadBubble' },
    '../../features/navigation/scene-blur': sceneModule,
    '../../ui/theme-context': { useTheme: () => ({ colors: { background: 'current-theme' } }) },
  });
  const tabs = TabLayout().props.children[0];
  const route = { name };
  const scene = tabs.props.screenLayout({ route, children: 'tab content' });
  const bar = tabs.props.tabBar({ state: { index: 0, routes: [route] } });
  return { scene: scene.type(scene.props), target: scene.props.target, barTarget: bar.props.blurTarget };
}

test('every Android tab keeps its flex viewport with no live blur target', () => {
  for (const route of ['index', 'listings', 'messages', 'favorites', 'account']) {
    const { scene, target, barTarget } = renderTab('android', route);
    assert.equal(target, null);
    assert.equal(barTarget, null);
    assert.equal(scene.type, 'View');
    assert.equal(scene.props.style.flex, 1);
    assert.equal(scene.props.children, 'tab content');
  }
});

test('iOS and web tabs still keep their own whole-scene blur target', () => {
  for (const [platform, route] of [['ios', 'messages'], ['ios', 'index'], ['web', 'index']]) {
    const { scene, target, barTarget } = renderTab(platform, route);
    assert.ok(target);
    assert.equal(barTarget, target);
    assert.equal(scene.type, 'BlurTarget');
    assert.equal(scene.props.ref, target);
    assert.equal(scene.props.children, 'tab content');
  }
});
