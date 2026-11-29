// Bypass Expo CLI's remote native-modules version fetch that triggers
// "TypeError: Body is unusable: Body has already been read" on Node 24 undici.
process.env.EXPO_NO_DEPENDENCY_VALIDATION = '1';
require('expo/bin/cli');
