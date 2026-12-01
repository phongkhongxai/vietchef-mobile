const bookingTabs = {
  'Booking Confirmed': 'confirm',
  'Booking Expired': 'cancel',
  'Booking Overdue & Refunded': 'cancel',
  'Please Confirm Your Booking with a Deposit': 'pending',
  'Booking Created Successfully': 'pending',
  'Deposit Successful': 'paidDeposit',
  'Payment Successful': 'paidDeposit',
};

const walletScreens = ['Wallet', 'WalletScreen', 'CustomerWalletScreen', 'ChefEarningsScreen'];
const bookingScreens = [
  'Booking', 'BookingScreen', 'BookingDetail', 'CustomerBookingScreen',
  'CustomerBookingManagementScreen', 'ChefBookingManagementScreen', 'PaymentCycle',
];

export function mergeNotifications(previous, page) {
  return [...new Map([...previous, ...page].map(item => [item.id, item])).values()];
}

export function notificationRoute(item, role) {
  const chef = role === 'ROLE_CHEF';
  if (walletScreens.includes(item.screen)) return '/screen/wallet';
  if (item.screen === 'ChefProfile') return '/screen/profileDetail';
  if (item.screen === 'BookingDetail' && item.bookingDetailId != null) {
    return chef
      ? { pathname: '/screen/detailsScheduleBooking', params: { bookingId: item.bookingDetailId } }
      : { pathname: '/screen/viewDetailBookingDetails', params: { bookingDetailsId: item.bookingDetailId } };
  }

  const tab = Object.prototype.hasOwnProperty.call(bookingTabs, item.title) ? bookingTabs[item.title] : null;
  if (tab || bookingScreens.includes(item.screen)) {
    if (chef) return '/(chef)/history';
    return tab ? { pathname: '/screen/history', params: { tab } } : '/screen/history';
  }
  if (item.screen === 'ChefDashboard' && chef) return '/(chef)/home';
  return null;
}
