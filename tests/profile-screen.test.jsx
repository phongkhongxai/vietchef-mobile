import React from 'react';
import { Keyboard, Pressable, Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import { TabView } from 'react-native-tab-view';
import ProfileDetail from '../app/screen/profileDetail';
import { ActionButton } from '../components/VietChefUI';
import { AuthContext } from '../config/AuthContext';
import { savePersonalProfile } from '../config/profile';

const mockGet = jest.fn();
const mockPut = jest.fn();
jest.mock('../config/AXIOS_API', () => () => ({ get: mockGet, put: mockPut }));
jest.mock('../config/AuthContext', () => ({ AuthContext: require('react').createContext() }));
jest.mock('../config/profile', () => ({
  ...jest.requireActual('../config/profile'),
  savePersonalProfile: jest.fn(),
}));
jest.mock('../components/header', () => () => null);
jest.mock('../context/commonNoti', () => ({ useCommonNoification: () => ({ showModal: jest.fn() }) }));
jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-image-picker', () => ({}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('expo-router', () => ({ useFocusEffect: callback => require('react').useEffect(callback, [callback]) }));
jest.mock('react-native-tab-view', () => ({
  TabView: ({ navigationState, renderScene }) => renderScene({ route: navigationState.routes[navigationState.index] }),
}));
jest.mock('i18next', () => ({ t: key => key }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: key => key }) }));

const personal = { id: 42, fullName: 'Original Name', gender: 'default', phone: null };
const chef = { id: 7, bio: 'Original bio', country: 'Vietnam', price: 20 };
let view;

async function mount(roleName = 'ROLE_CUSTOMER') {
  mockGet.mockImplementation(async url => ({ status: 200, data: url.includes('/chefs/') ? chef : personal }));
  await act(async () => {
    view = create(
      <AuthContext.Provider value={{ user: { roleName, userId: personal.id, chefId: chef.id }, setUser: jest.fn() }}>
        <ProfileDetail />
      </AuthContext.Provider>
    );
  });
}

function press(label) {
  const button = view.root.findAllByType(ActionButton).find(node => node.props.label === label);
  expect(button).toBeDefined();
  const control = button.findByType(Pressable);
  expect(control.props.disabled).toBe(false);
  return control.props.onPress();
}

function feedback() {
  return view.root.findAllByType(Text).find(node => node.props.accessibilityLiveRegion === 'polite')?.props.children;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
});

afterEach(() => {
  act(() => view?.unmount());
  jest.restoreAllMocks();
});

test('shows that there are no changes when the customer presses Save', async () => {
  await mount();
  act(() => { press('editProfile'); });
  act(() => { press('save'); });
  expect(feedback()).toBe('profileEdit.noChanges');
  expect(savePersonalProfile).not.toHaveBeenCalled();
});

test('shows save errors without losing the draft and confirms a successful retry', async () => {
  await mount();
  savePersonalProfile.mockRejectedValueOnce(new Error('Save failed')).mockResolvedValueOnce({ ...personal, fullName: 'New Name' });
  act(() => { press('editProfile'); });
  const fullName = view.root.findAllByType(TextInput).find(node => node.props.value === 'Original Name');
  act(() => fullName.props.onChangeText('New Name'));

  await act(async () => { await press('save'); });
  expect(feedback()).toBe('Save failed');
  expect(view.root.findAllByType(TextInput).some(node => node.props.value === 'New Name')).toBe(true);

  await act(async () => { await press('save'); });
  expect(savePersonalProfile).toHaveBeenLastCalledWith(expect.anything(), { fullName: 'New Name' }, null);
  expect(feedback()).toBe('updateProfileSuccess');
});

test('the footer saves the chef form when the chef tab is selected', async () => {
  await mount('ROLE_CHEF');
  mockPut.mockResolvedValueOnce({ data: { ...chef, bio: 'New bio' } });
  act(() => view.root.findByType(TabView).props.onIndexChange(1));
  act(() => { press('editProfile'); });
  const bio = view.root.findAllByType(TextInput).find(node => node.props.value === 'Original bio');
  act(() => bio.props.onChangeText('New bio'));
  await act(async () => { await press('save'); });

  expect(mockPut).toHaveBeenCalledWith('/chefs/my-chef', { bio: 'New bio' });
  expect(savePersonalProfile).not.toHaveBeenCalled();
  expect(feedback()).toBe('updateChefProfileSuccess');
});
