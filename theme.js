export const colors = {
  canvas: '#FAF5EC',
  surface: '#FFFFFF',
  ink: '#30231E',
  muted: '#695B52',
  border: '#EADDCF',
  brand: '#963B25',
  brandSoft: '#F6E4D8',
  success: '#315C49',
  successSoft: '#E7F0E9',
  warning: '#795107',
  warningSoft: '#FFF0CB',
  error: '#972F2A',
  errorSoft: '#FDEAE6',
};

export const fonts = { regular: 'nunito-regular', bold: 'nunito-bold' };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { small: 10, control: 14, card: 20, pill: 100 };

export const uiStyles = {
  screen: { flex: 1, backgroundColor: colors.canvas },
  surface: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
  title: { fontFamily: fonts.bold, color: colors.ink, fontSize: 24 },
  heading: { fontFamily: fonts.bold, color: colors.ink, fontSize: 19 },
  body: { fontFamily: fonts.regular, color: colors.ink, fontSize: 15 },
  caption: { fontFamily: fonts.regular, color: colors.muted, fontSize: 13 },
};
