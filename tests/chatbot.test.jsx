import React from 'react';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { act, create } from 'react-test-renderer';
import CustomChat from '../components/CustomChat';

jest.mock('i18next', () => ({ t: key => key }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

test('uses the support callback and disables the input when FAQ is unavailable', () => {
  const contact = jest.fn();
  let view;
  act(() => {
    view = create(<CustomChat messages={[{ role: 'assistant', content: 'FAQ unavailable', suggestContactAdmin: true }]}
      onSendMessage={jest.fn()} callApi={jest.fn()} onContactAdmin={contact} unavailable />);
  });
  const button = view.root.findAllByType(TouchableOpacity).find(node =>
    node.findAllByType(Text).some(text => text.props.children === 'contactSupport'));
  act(() => button.props.onPress());
  expect(contact).toHaveBeenCalledTimes(1);
  expect(view.root.findByType(TextInput).props.editable).toBe(false);
  act(() => view.unmount());
});

test('one in-flight FAQ request prevents duplicate taps', async () => {
  let finish;
  const callApi = jest.fn(() => new Promise(resolve => { finish = resolve; }));
  const onSendMessage = jest.fn();
  let view;
  act(() => {
    view = create(<CustomChat messages={[]} onSendMessage={onSendMessage} callApi={callApi} onContactAdmin={jest.fn()} />);
  });
  const quickPick = view.root.findAllByType(TouchableOpacity).find(node =>
    node.findAllByType(Text).some(text => text.props.children === 'whatIsVietChef'));
  act(() => {
    quickPick.props.onPress();
    quickPick.props.onPress();
  });
  expect(callApi).toHaveBeenCalledTimes(1);
  expect(onSendMessage).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  act(() => view.unmount());
});
