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

function renderTab(name) {
  const { default: TabLayout } = load('app/(tabs)/_layout.tsx', {
    'expo-router': { Tabs: { Screen: 'Screen' }, usePathname: () => '/' },
    'react-native': { View: 'View' },
    '../../features/navigation/bottom-navigation': { BottomNavigation: 'BottomNavigation' },
    '../../features/navigation/hamad-bubble': { HamadBubble: 'HamadBubble' },
    '../../ui/theme-context': { useTheme: () => ({ colors: { background: 'current-theme' } }) },
  });
  const tabs = TabLayout().props.children[0];
  const route = { name };
  const scene = tabs.props.screenLayout({ route, children: 'tab content' });
  const bar = tabs.props.tabBar({ state: { index: 0, routes: [route] } });
  return { scene, bar };
}

test('every tab keeps its flex viewport and forwards navigation state to the bar', () => {
  for (const route of ['index', 'listings', 'messages', 'favorites', 'account']) {
    const { scene, bar } = renderTab(route);
    assert.equal(scene.type, 'View');
    assert.equal(scene.props.style.flex, 1);
    assert.equal(scene.props.children, 'tab content');
    assert.equal(bar.type, 'BottomNavigation');
    assert.equal(bar.props.state.routes[0].name, route);
  }
});

test('Android paints the navigation inset in the active theme and leaves the keyboard area alone', () => {
  const styles = [];
  let bottom = 24;
  let keyboard = false;
  const { AndroidNavigationArea } = load('ui/android-navigation-area.tsx', {
    'expo-navigation-bar': { NavigationBar: { setStyle: style => styles.push(style) } },
    react: { useEffect: run => run(), useState: initial => [initial()] },
    'react-native': {
      View: 'View',
      StyleSheet: { create: value => value },
      Keyboard: { isVisible: () => keyboard, addListener: () => ({ remove() {} }) },
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom }) },
  });
  for (const [backgroundColor, iconStyle] of [['#18211E', 'light'], ['#F7F9F8', 'dark']]) {
    const inset = AndroidNavigationArea({ backgroundColor, iconStyle });
    assert.equal(inset.props.pointerEvents, 'none');
    assert.equal(inset.props.style[0].bottom, 0);
    assert.equal(inset.props.style[1].height, bottom);
    assert.equal(inset.props.style[1].backgroundColor, backgroundColor);
  }
  assert.deepEqual(styles, ['light', 'dark']);
  keyboard = true;
  assert.equal(AndroidNavigationArea({ backgroundColor: '#F7F9F8', iconStyle: 'dark' }), null);
  keyboard = false;
  bottom = 0;
  assert.equal(AndroidNavigationArea({ backgroundColor: '#F7F9F8', iconStyle: 'dark' }), null);
});
