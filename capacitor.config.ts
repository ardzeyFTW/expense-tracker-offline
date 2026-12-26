import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.expensetracker.tablet',
  appName: 'Expense Tracker',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F5F5F7',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: '#F5F5F7',
      style: 'LIGHT',
    },
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
  },
};

export default config;
