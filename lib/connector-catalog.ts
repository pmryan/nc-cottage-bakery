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
    name: 'App secrets',
    group: 'app',
    description:
      'Required for signed-in sessions and the menu editor. Generate strong random values; never reuse them across environments.',
    fields: [
      {
        key: 'AUTH_SECRET',
        label: 'Auth.js secret',
        secret: true,
        help: 'openssl rand -base64 32',
      },
      {
        key: 'ADMIN_PASSWORD',
        label: 'Admin editor password',
        secret: true,
        help: 'Used at /admin. Stored only in env, never in the browser bundle.',
      },
      {
        key: 'AUTH_URL',
        label: 'Auth URL',
        secret: false,
        placeholder: 'http://localhost:3000',
        help: 'Leave blank on Vercel. A localhost value must not be copied to a public site.',
      },
    ],
    requiredKeys: ['AUTH_SECRET', 'ADMIN_PASSWORD'],
  },
  {
    id: 'google',
    name: 'Google',
    group: 'auth',
    description: 'Sign in with Google. Create an OAuth client in Google Cloud Console.',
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
    description: 'Sign in with Apple. The client secret is a JWT you generate from your Apple key.',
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
      'Sends passwordless sign-in links through the bakery Gmail account. Create a Google App Password (Google Account → Security → 2-Step Verification → App passwords). Do not use your normal Gmail password.',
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
        label: 'SMTP host',
        secret: false,
        placeholder: 'smtp.gmail.com',
        help: 'Leave as smtp.gmail.com unless Google tells you otherwise.',
      },
      {
        key: 'EMAIL_SERVER_PORT',
        label: 'SMTP port',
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
    description: 'Creates draft orders in Square. Use sandbox tokens until you go live.',
    docsUrl: 'https://developer.squareup.com/apps',
    fields: [
      {
        key: 'SQUARE_ACCESS_TOKEN',
        label: 'Access token',
        secret: true,
        help: 'Sandbox tokens start with sandbox-sq0atb-. Do not paste the Application ID.',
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
    name: 'Image uploads (Vercel Blob)',
    group: 'storage',
    description: 'Stores customer inspiration photos. Add a Blob store on Vercel, then paste the write token.',
    docsUrl: 'https://vercel.com/docs/storage/vercel-blob',
    fields: [
      { key: 'BLOB_READ_WRITE_TOKEN', label: 'Blob read/write token', secret: true },
    ],
    requiredKeys: ['BLOB_READ_WRITE_TOKEN'],
  },
];

export const ALLOWED_SECRET_KEYS = new Set(
  CONNECTORS.flatMap((connector) => connector.fields.map((field) => field.key))
);

export function getConnector(id: string): ConnectorDefinition | undefined {
  return CONNECTORS.find((connector) => connector.id === id);
}
