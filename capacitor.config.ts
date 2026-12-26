import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.expensetracker.offline',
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
  },
};

export default config;
