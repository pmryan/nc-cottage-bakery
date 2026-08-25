import NextAuth from 'next-auth';
import type { NextAuthConfig } from 'next-auth';
import Google from 'next-auth/providers/google';
import Twitter from 'next-auth/providers/twitter';
import GitHub from 'next-auth/providers/github';
import Facebook from 'next-auth/providers/facebook';
import Apple from 'next-auth/providers/apple';
import Credentials from 'next-auth/providers/credentials';
import { isConnectorEnabled } from './connectors';
import { EMAIL_LINK_PROVIDER } from './email-login-shared';
import { consumeMagicToken } from './email-login';
import { getSecret } from './secrets';

function buildAuthProviders(): NextAuthConfig['providers'] {
  const providers: NextAuthConfig['providers'] = [];

  if (isConnectorEnabled('google')) {
    providers.push(
      Google({
        clientId: getSecret('GOOGLE_CLIENT_ID'),
        clientSecret: getSecret('GOOGLE_CLIENT_SECRET'),
      })
    );
  }

  if (isConnectorEnabled('twitter')) {
    providers.push(
      Twitter({
        clientId: getSecret('TWITTER_CLIENT_ID'),
        clientSecret: getSecret('TWITTER_CLIENT_SECRET'),
      })
    );
  }

  if (isConnectorEnabled('github')) {
    providers.push(
      GitHub({
        clientId: getSecret('GITHUB_CLIENT_ID'),
        clientSecret: getSecret('GITHUB_CLIENT_SECRET'),
      })
    );
  }

  if (isConnectorEnabled('facebook')) {
    providers.push(
      Facebook({
        clientId: getSecret('FACEBOOK_CLIENT_ID'),
        clientSecret: getSecret('FACEBOOK_CLIENT_SECRET'),
      })
    );
  }

  if (isConnectorEnabled('apple')) {
    providers.push(
      Apple({
        clientId: getSecret('APPLE_CLIENT_ID'),
        clientSecret: getSecret('APPLE_CLIENT_SECRET'),
      })
    );
  }

  providers.push(
    Credentials({
      id: EMAIL_LINK_PROVIDER,
      name: 'Email',
      credentials: {
        token: { label: 'Token', type: 'text' },
      },
      async authorize(credentials) {
        const token = typeof credentials?.token === 'string' ? credentials.token : '';
        const email = consumeMagicToken(token);
        if (!email) return null;
        return { id: email, email, name: email.split('@')[0] };
      },
    })
  );

  return providers;
}

function authConfig(): NextAuthConfig {
  const secret = getSecret('AUTH_SECRET');
  if (process.env.NODE_ENV === 'development' && !secret) {
    console.warn(
      '\n[Auth.js] AUTH_SECRET is missing.\n' +
        '   Generate one with `openssl rand -base64 32` and add it in /admin (Connectors) or .env.local.\n'
    );
  }

  return {
    providers: buildAuthProviders(),
    pages: {
      signIn: '/login',
      error: '/login',
    },
    session: {
      strategy: 'jwt',
      maxAge: 60 * 60 * 24 * 30,
    },
    callbacks: {
      async jwt({ token, user }) {
        if (user?.email) token.email = user.email;
        return token;
      },
      async session({ session, token }) {
        if (session.user && typeof token.email === 'string') {
          session.user.email = token.email;
        }
        return session;
      },
    },
    trustHost: true,
    secret,
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => authConfig());
