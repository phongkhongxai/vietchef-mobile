import { StyleSheet } from 'react-native';
import { colors, fonts, radius, space } from './theme';

export const commonStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 0,
    backgroundColor: colors.canvas,
  },
  containerContent: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingBottom: 0,
    paddingTop: 10,
    backgroundColor: colors.canvas,
    // fontFamily: 'nunito-medium',
    // justifyContent:'center',
    // alignItems:'center'
  },
  titleText: {
    // fontFamily: 'nunito-bold',
    margin: 25,
    fontSize: 28,
    color: colors.brand,
    fontFamily: fonts.bold,
    textAlign: 'center',
    marginBottom: 30,
    fontWeight: "bold",
  },
  subTitleText: {
    // fontFamily: 'nunito-bold',
    margin: 25,
    fontSize: 21,
    color: colors.ink,
    fontFamily: fonts.bold,
    textAlign: 'center',
    marginBottom: 30,
    fontWeight: "bold",
  },
  flagButton: {
    position: 'absolute',
    right: 20,
    top: 60,
  },
  flagIcon: {
    width: 40,
    height: 40,
  },
  labelInput: {
    fontWeight: 'bold',
    fontSize: 16,
    marginTop: 5
  },
  input: {
    minHeight: 50,
    borderRadius: radius.control,
    marginBottom: 15,
    marginTop: 10,
    paddingLeft: 20,
    paddingRight: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.ink,
    fontFamily: fonts.regular,
  },
  inputDes: {
    borderRadius: 10,
    marginBottom: 15,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFF8EF',
    borderWidth: 1,
    borderColor: '#968B7B',
    height: 100,

  },
  subButton: {
    textAlign: 'center',
    color: '#A9411D',
    marginBottom: 20,
  },
  mainButtonContainer: {
    alignItems: 'center',
    textAlign: 'center'
  },
  buttonContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 50
  },
  mainButton: {
    padding: 13,
    marginTop: 10,
    borderWidth: 1,
    backgroundColor: colors.brand,
    borderColor: colors.brand,
    borderRadius: radius.control,
    width: '100%',
    maxWidth: 420,
    minHeight: 48,
  },
  textMainButton: {
    textAlign: 'center',
    fontSize: 18,
    color: '#fff',
    // fontFamily: 'nunito-bold',
  },
  orText: {
    textAlign: 'center',
    color: '#CCCCCC',
    marginVertical: 20,
  },
  googleButton: {
    borderRadius: 30,
    height: 50,
    borderWidth: 1,
    borderColor: '#EBE5DD'
  },
  facebookButton: {
    borderRadius: 8,
  },
  socialButtonText: {
    marginLeft: 10,
  },
  searchContainer: {
    flexDirection: 'row',
    backgroundColor: '#F2F2F2',
    borderRadius: 25,
    margin: 10,
    paddingHorizontal: 15,
    alignItems: 'center',
  },
  searchIcon: {
    color: 'gray',
    fontSize: 20,
    marginRight: 10,
  },
  searchInput: {
    fontSize: 16,
    paddingVertical: 15,
    color: '#000',
  },
});
