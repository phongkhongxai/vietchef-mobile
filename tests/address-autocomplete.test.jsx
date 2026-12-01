import React, { useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import AddressAutocomplete from '../components/AddressAutocomplete';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: key => key }) }));

test('debounces Vietnamese address input and uses the coordinates in the selected suggestion', async () => {
  jest.useFakeTimers();
  const suggestion = { id: 'a1', address: '12 Nguyễn Huệ', latitude: 10.77, longitude: 106.7 };
  const api = { get: jest.fn().mockResolvedValue({ data: [suggestion] }) };
  const selected = jest.fn();
  function Form() {
    const [value, setValue] = useState('');
    return <AddressAutocomplete api={api} value={value} onChangeText={setValue} onSelect={item => {
      setValue(item.address);
      selected(item);
    }} />;
  }

  let view;
  try {
    act(() => { view = create(<Form />); });
    const input = () => view.root.findByType(TextInput);
    act(() => input().props.onChangeText('12'));
    act(() => jest.advanceTimersByTime(400));
    expect(api.get).not.toHaveBeenCalled();
    act(() => input().props.onChangeText('12 Nguyễn'));
    act(() => jest.advanceTimersByTime(200));
    act(() => input().props.onChangeText('12 Nguyễn Huệ'));
    await act(async () => jest.advanceTimersByTime(400));

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/locations/autocomplete', {
      params: { q: '12 Nguyễn Huệ' }, signal: expect.anything(),
    });
    act(() => view.root.findByType(Pressable).props.onPress());
    expect(selected).toHaveBeenCalledWith(suggestion);
    expect(input().props.value).toBe(suggestion.address);
  } finally {
    act(() => view?.unmount());
    jest.useRealTimers();
  }
});

test.each([
  ['noSuggestions', { data: [] }, null],
  ['unavailable', null, { response: { status: 503 } }],
])('shows %s when typing yields no usable suggestions', async (status, result, error) => {
  jest.useFakeTimers();
  const api = { get: jest.fn() };
  if (error) api.get.mockRejectedValue(error);
  else api.get.mockResolvedValue(result);

  function Form() {
    const [value, setValue] = useState('');
    return <AddressAutocomplete api={api} value={value} onChangeText={setValue} />;
  }

  let view;
  try {
    act(() => { view = create(<Form />); });
    const input = view.root.findByType(TextInput);
    const statusText = () => view.root.findByType(Text).props.children;
    act(() => input.props.onChangeText('Nguyễn Huệ'));
    expect(statusText()).toBe('addressLookup.searching');

    await act(async () => jest.advanceTimersByTime(400));
    expect(statusText()).toBe(`addressLookup.${status}`);
    expect(input.props.value).toBe('Nguyễn Huệ');
    expect(input.props.editable).toBe(true);
  } finally {
    act(() => view?.unmount());
    jest.useRealTimers();
  }
});
