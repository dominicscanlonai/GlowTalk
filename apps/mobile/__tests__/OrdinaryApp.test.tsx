import React from 'react';
import {TextInput} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import type {MicroApi} from '../src/api';
import {OrdinaryApp} from '../src/OrdinaryApp';
import {ChatsScreen} from '../src/screens/ChatsScreen';
import {ConversationScreen} from '../src/screens/ConversationScreen';

test('signs in and opens a real conversation without showing demo messages', async () => {
  jest.useFakeTimers();
  const peer = {publicId: 'conversation', peerId: 'peer', displayName: 'Synthetic contact'};
  const api = {
    login: jest.fn().mockResolvedValue({publicId: 'self', username: 'synthetic', displayName: 'Synthetic user'}),
    listDirectConversations: jest.fn().mockResolvedValue([peer]),
    listConversationMessages: jest.fn().mockResolvedValue({messages: [], nextSinceId: 0}),
    sendMessage: jest.fn().mockResolvedValue({id: 1, publicId: 'message'}),
  } as unknown as MicroApi;
  let app!: ReactTestRenderer.ReactTestRenderer;
  try {
    await ReactTestRenderer.act(() => {
      app = ReactTestRenderer.create(<OrdinaryApp api={api} />);
    });
    await ReactTestRenderer.act(() => {
      jest.advanceTimersByTime(900);
    });
    await ReactTestRenderer.act(() => {
      const [username, password] = app.root.findAllByType(TextInput);
      username.props.onChangeText('synthetic');
      password.props.onChangeText('fixture-password');
    });
    await ReactTestRenderer.act(async () => {
      const [button] = app.root.findAll(node =>
        node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function',
      );
      await button.props.onPress();
    });
    expect(api.login).toHaveBeenCalledWith({emailOrUsername: 'synthetic', password: 'fixture-password'});
    const chat = app.root.findByType(ChatsScreen);
    expect(chat.props.live.conversations).toEqual([peer]);
    await ReactTestRenderer.act(() => {
      chat.props.live.onOpen(peer);
    });
    const thread = app.root.findByType(ConversationScreen);
    expect(thread.props.live.messages).toEqual([]);
    await thread.props.live.onSend('Synthetic message');
    expect(api.sendMessage).toHaveBeenCalledWith({
      conversationId: peer.publicId, recipientUserPublicId: peer.peerId, body: 'Synthetic message',
    });
  } finally {
    await ReactTestRenderer.act(() => app?.unmount());
    jest.useRealTimers();
  }
});
