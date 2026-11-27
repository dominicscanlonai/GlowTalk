const fs = require('fs');
const path = require('path');
const Module = require('module');
const babel = require('@babel/core');
const React = require('react');
const renderer = require('react-test-renderer');

const projectRoot = path.resolve(__dirname, '..');
const outDir = path.join(projectRoot, 'screenshots', 'previews');

function host(name) {
  return React.forwardRef((props, ref) => React.createElement(name, {...props, ref}, props.children));
}

const reactNativeMock = {
  View: host('View'),
  Text: host('Text'),
  ScrollView: host('ScrollView'),
  SafeAreaView: host('SafeAreaView'),
  Pressable: host('Pressable'),
  StatusBar: host('StatusBar'),
  StyleSheet: {create: styles => styles},
};

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'react-native') {
    return reactNativeMock;
  }
  return originalLoad(request, parent, isMain);
};

function register(ext) {
  const previous = require.extensions[ext] || require.extensions['.js'];
  require.extensions[ext] = function transpile(module, filename) {
    if (!filename.startsWith(projectRoot) || filename.includes('node_modules')) {
      return previous(module, filename);
    }

    const source = fs.readFileSync(filename, 'utf8');
    const {code} = babel.transformSync(source, {
      filename,
      presets: [require.resolve('@react-native/babel-preset')],
      babelrc: false,
      configFile: false,
    });

    return module._compile(code, filename);
  };
}

['.js', '.jsx', '.ts', '.tsx'].forEach(register);

const {PhoneFrame} = require(path.join(projectRoot, 'src/components/PhoneFrame'));
const {ChatsScreen} = require(path.join(projectRoot, 'src/screens/ChatsScreen'));
const {ConversationScreen} = require(path.join(projectRoot, 'src/screens/ConversationScreen'));

function frame(title, child) {
  return React.createElement(PhoneFrame, {title}, child);
}

const previews = [
  ['chats-screen', frame('Chats List', React.createElement(ChatsScreen))],
  ['conversation-screen', frame('Active Conversation', React.createElement(ConversationScreen, {mode: 'chat'}))],
  ['secure-locked-bubble', frame('Locked Secure Message', React.createElement(ConversationScreen, {mode: 'locked'}))],
  ['secure-unlock-panel', frame('Secure Unlock Panel', React.createElement(ConversationScreen, {mode: 'unlock'}))],
  ['verified-message-bubble', frame('Verified Message', React.createElement(ConversationScreen, {mode: 'verified'}))],
];

fs.mkdirSync(outDir, {recursive: true});

for (const [name, element] of previews) {
  const tree = renderer.create(element).toJSON();
  fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(tree, null, 2));
}

console.log(`Wrote ${previews.length} preview trees to ${outDir}`);
