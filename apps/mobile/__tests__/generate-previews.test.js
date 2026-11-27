const fs = require('fs');
const path = require('path');
const React = require('react');
const renderer = require('react-test-renderer');

const {PhoneFrame} = require('../src/components/PhoneFrame');
const {ChatsScreen} = require('../src/screens/ChatsScreen');
const {ConversationScreen} = require('../src/screens/ConversationScreen');

// Preview export is opt-in so ordinary Jest runs never overwrite recovered assets.
const OUT_DIR = process.env.GLOWTALK_PREVIEW_OUTPUT_DIR;

function frame(title, child) {
  return React.createElement(PhoneFrame, {title}, child);
}

function saveJson(name, tree) {
  fs.mkdirSync(OUT_DIR, {recursive: true});
  fs.writeFileSync(path.join(OUT_DIR, `${name}.json`), JSON.stringify(tree, null, 2));
}

const previews = [
  ['chats-screen', frame('Chats List', React.createElement(ChatsScreen)), 'Project Aurora'],
  ['conversation-screen', frame('Active Conversation', React.createElement(ConversationScreen, {mode: 'chat'})), 'Hey! How was your day?'],
  ['secure-locked-bubble', frame('Locked Secure Message', React.createElement(ConversationScreen, {mode: 'locked'})), 'Protected content'],
  ['secure-unlock-panel', frame('Secure Unlock Panel', React.createElement(ConversationScreen, {mode: 'unlock'})), 'Secure unlock'],
  ['verified-message-bubble', frame('Verified Message', React.createElement(ConversationScreen, {mode: 'verified'})), 'Identity verified'],
];

it.each(previews)('renders the expected fixture in the %s preview', async (name, element, fixtureText) => {
  let preview;
  await renderer.act(async () => {
    preview = renderer.create(element);
  });
  try {
    const tree = preview.toJSON();
    expect(tree?.children?.length).toBeGreaterThan(0);
    expect(JSON.stringify(tree)).toContain(fixtureText);
    if (OUT_DIR) {
      saveJson(name, tree);
    }
  } finally {
    await renderer.act(async () => {
      preview.unmount();
    });
  }
});
