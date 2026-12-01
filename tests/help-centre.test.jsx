import React from 'react';
import { TouchableOpacity } from 'react-native';
import { act, create } from 'react-test-renderer';
import HelpCentre from '../app/screen/helpCentre';

const mockGet = jest.fn();
const mockPush = jest.fn();
const mockShowModal = jest.fn();
const mockUser = { fullName: 'Customer' };
jest.mock('../config/AXIOS_API', () => () => ({ get: mockGet }));
jest.mock('../config/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../components/header', () => () => null);
jest.mock('../context/commonNoti', () => ({ useCommonNoification: () => ({ showModal: mockShowModal }) }));
jest.mock('expo-router', () => ({
  router: { push: (...args) => mockPush(...args) },
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('i18next', () => ({ t: key => key }));

let view;

beforeEach(() => {
  jest.clearAllMocks();
  act(() => { view = create(<HelpCentre />); });
});

afterEach(() => act(() => view.unmount()));

test('opens chat for the support username returned by the backend', async () => {
  mockGet.mockResolvedValueOnce({ data: { username: 'real-admin', fullName: 'Hỗ trợ VietChef' } });

  await act(async () => { await view.root.findByType(TouchableOpacity).props.onPress(); });

  expect(mockGet).toHaveBeenCalledWith('/support/contact', { signal: expect.anything() });
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/screen/message',
    params: { contact: JSON.stringify({ id: 'real-admin', name: 'Hỗ trợ VietChef' }) },
  });
});

test('does not open a chat when the support account is unavailable', async () => {
  mockGet.mockResolvedValueOnce({ data: {} });

  await act(async () => { await view.root.findByType(TouchableOpacity).props.onPress(); });

  expect(mockPush).not.toHaveBeenCalled();
  expect(mockShowModal).toHaveBeenCalledWith('modal.error', 'errors.supportUnavailable', 'Failed');
});
