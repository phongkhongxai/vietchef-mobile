import React from 'react';
import { FlatList } from 'react-native';
import { act, create } from 'react-test-renderer';
import NotificationScreen from '../app/screen/notification';

const mockGet = jest.fn();
const mockPut = jest.fn();
const mockPush = jest.fn();
const mockRefreshCounts = jest.fn();
const mockUser = { userId: 42, roleName: 'ROLE_CUSTOMER' };
const mockTranslate = key => key;
const mockApi = { get: mockGet, put: mockPut };
jest.mock('../config/AXIOS_API', () => () => mockApi);
jest.mock('../config/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../config/SocketContext', () => ({
  useSocket: () => ({ notificationCounts: { notiNotChat: 1 }, notificationRevision: 0, refreshNotificationCounts: mockRefreshCounts }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
  Redirect: () => null,
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: mockTranslate }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../components/header', () => () => null);
jest.mock('../components/VietChefUI', () => ({ ActionButton: () => null, StatePanel: () => null }));

let view;
const notification = { id: 17, title: 'Booking Confirmed', screen: 'Booking', read: false };

beforeEach(async () => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ data: { content: [notification], pageNo: 0, last: true } });
  mockPut.mockResolvedValue({});
  await act(async () => { view = create(<NotificationScreen />); });
});

afterEach(() => act(() => view?.unmount()));

test('pressing an unread notification saves the read status and refreshes the bell count', async () => {
  const list = view.root.findByType(FlatList);
  await act(async () => { await list.props.renderItem({ item: list.props.data[0] }).props.onPress(); });

  expect(mockPut).toHaveBeenCalledWith('/notifications/my', null, { params: { ids: 17 } });
  expect(list.props.data[0].read).toBe(true);
  expect(mockRefreshCounts).toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/screen/history', params: { tab: 'confirm' } });
});

test('a failed read update leaves the notification unread', async () => {
  mockPut.mockRejectedValueOnce(new Error('Network down'));
  const list = view.root.findByType(FlatList);
  await act(async () => { await list.props.renderItem({ item: list.props.data[0] }).props.onPress(); });

  expect(list.props.data[0].read).toBe(false);
  expect(mockPush).not.toHaveBeenCalled();
});
