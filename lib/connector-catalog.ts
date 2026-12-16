export type ConnectorGroup = 'app' | 'auth' | 'payments' | 'email' | 'storage';

export interface ConnectorField {
  key: string;
  label: string;
  secret: boolean;
  placeholder?: string;
  help?: string;
  options?: string[];
}

export interface ConnectorDefinition {
  id: string;
  name: string;
  group: ConnectorGroup;
  description: string;
  docsUrl?: string;
  fields: ConnectorField[];
  requiredKeys: string[];
  authProviderId?: string;
  callbackPath?: string;
}

export const CONNECTORS: ConnectorDefinition[] = [
  {
    id: 'app',
    name: 'Bakery sign-in',
    group: 'app',
    description: 'Keeps owner and customer sign-in working. These values stay on the server.',
    fields: [
      {
        key: 'AUTH_SECRET',
        label: 'Sign-in key',
        secret: true,
        help: 'A long random value. It is never shown again after you save it.',
      },
      {
        key: 'ADMIN_PASSWORD',
        label: 'Bakery password',
        secret: true,
        help: 'Password for the first admin account. It is never shown again after you save it.',
      },
    ],
    requiredKeys: ['AUTH_SECRET', 'ADMIN_PASSWORD'],
  },
  {
    id: 'google',
    name: 'Google',
    group: 'auth',
    description: 'Let customers sign in with Google.',
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
    fields: [
      { key: 'GOOGLE_CLIENT_ID', label: 'Client ID', secret: false, placeholder: '....apps.googleusercontent.com' },
      { key: 'GOOGLE_CLIENT_SECRET', label: 'Client secret', secret: true },
    ],
    requiredKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    authProviderId: 'google',
    callbackPath: '/api/auth/callback/google',
  },
  {
    id: 'apple',
    name: 'Apple',
    group: 'auth',
    description: 'Let customers sign in with Apple.',
    docsUrl: 'https://developer.apple.com/account/resources/identifiers/list/serviceId',
    fields: [
      { key: 'APPLE_CLIENT_ID', label: 'Service ID', secret: false },
      { key: 'APPLE_CLIENT_SECRET', label: 'Client secret (JWT)', secret: true },
    ],
    requiredKeys: ['APPLE_CLIENT_ID', 'APPLE_CLIENT_SECRET'],
    authProviderId: 'apple',
    callbackPath: '/api/auth/callback/apple',
  },
  {
    id: 'facebook',
    name: 'Facebook / Instagram',
    group: 'auth',
    description: 'Meta login. Instagram uses the same Facebook app credentials.',
    docsUrl: 'https://developers.facebook.com/apps/',
    fields: [
      { key: 'FACEBOOK_CLIENT_ID', label: 'App ID', secret: false },
      { key: 'FACEBOOK_CLIENT_SECRET', label: 'App secret', secret: true },
    ],
    requiredKeys: ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET'],
    authProviderId: 'facebook',
    callbackPath: '/api/auth/callback/facebook',
  },
  {
    id: 'github',
    name: 'GitHub',
    group: 'auth',
    description: 'Sign in with GitHub. Use an OAuth App, not a personal access token.',
    docsUrl: 'https://github.com/settings/developers',
    fields: [
      { key: 'GITHUB_CLIENT_ID', label: 'Client ID', secret: false },
      { key: 'GITHUB_CLIENT_SECRET', label: 'Client secret', secret: true },
    ],
    requiredKeys: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
    authProviderId: 'github',
    callbackPath: '/api/auth/callback/github',
  },
  {
    id: 'twitter',
    name: 'X (Twitter)',
    group: 'auth',
    description: 'Sign in with X. Use OAuth 2.0 client ID and secret from the developer portal.',
    docsUrl: 'https://developer.x.com/en/portal/dashboard',
    fields: [
      { key: 'TWITTER_CLIENT_ID', label: 'Client ID', secret: false },
      { key: 'TWITTER_CLIENT_SECRET', label: 'Client secret', secret: true },
    ],
    requiredKeys: ['TWITTER_CLIENT_ID', 'TWITTER_CLIENT_SECRET'],
    authProviderId: 'twitter',
    callbackPath: '/api/auth/callback/twitter',
  },
  {
    id: 'email',
    name: 'Email (Gmail SMTP)',
    group: 'email',
    description:
      'Sends sign-in email from the bakery Gmail account. Use a Google app password, not the everyday Gmail password.',
    docsUrl: 'https://myaccount.google.com/apppasswords',
    fields: [
      {
        key: 'EMAIL_SERVER_USER',
        label: 'Gmail address',
        secret: false,
        placeholder: 'bakery@gmail.com',
      },
      {
        key: 'EMAIL_SERVER_PASSWORD',
        label: 'Gmail app password',
        secret: true,
        help: '16-character app password, not the Gmail login password.',
      },
      {
        key: 'EMAIL_FROM',
        label: 'From address',
        secret: false,
        placeholder: 'Your NC Cottage Bakery <bakery@gmail.com>',
      },
      {
        key: 'EMAIL_SERVER_HOST',
        label: 'Mail server',
        secret: false,
        placeholder: 'smtp.gmail.com',
        help: 'Leave this as Google mail unless Google tells you otherwise.',
      },
      {
        key: 'EMAIL_SERVER_PORT',
        label: 'Mail port',
        secret: false,
        placeholder: '587',
      },
    ],
    requiredKeys: ['EMAIL_SERVER_PASSWORD', 'EMAIL_FROM'],
  },
  {
    id: 'square',
    name: 'Square',
    group: 'payments',
    description: 'Sends order requests to Square. Use the sandbox token while you are testing.',
    docsUrl: 'https://developer.squareup.com/apps',
    fields: [
      {
        key: 'SQUARE_ACCESS_TOKEN',
        label: 'Access token',
        secret: true,
        help: 'Use the sandbox access token while testing. Do not paste the application id.',
      },
      { key: 'SQUARE_LOCATION_ID', label: 'Location ID', secret: false },
      {
        key: 'SQUARE_ENVIRONMENT',
        label: 'Environment',
        secret: false,
        options: ['sandbox', 'production'],
        placeholder: 'sandbox',
      },
    ],
    requiredKeys: ['SQUARE_ACCESS_TOKEN', 'SQUARE_LOCATION_ID'],
  },
  {
    id: 'blob',
    name: 'Photo storage',
    group: 'storage',
    description: 'Stores customer photos and keeps the owner report when storage is connected.',
    docsUrl: 'https://vercel.com/docs/storage/vercel-blob',
    fields: [
      { key: 'BLOB_READ_WRITE_TOKEN', label: 'Storage token', secret: true },
    ],
    requiredKeys: ['BLOB_READ_WRITE_TOKEN'],
  },
];

export const ALLOWED_SECRET_KEYS = new Set([
  ...CONNECTORS.flatMap((connector) => connector.fields.map((field) => field.key)),
  'AUTH_URL',
]);

export function getConnector(id: string): ConnectorDefinition | undefined {
  return CONNECTORS.find((connector) => connector.id === id);
}
