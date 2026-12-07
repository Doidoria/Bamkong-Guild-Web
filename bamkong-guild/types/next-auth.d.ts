// bamkong-guild/types/next-auth.d.ts
import type { DefaultSession } from 'next-auth';

declare module 'next-auth' {
  interface Session {
    user: DefaultSession['user'] & {
      id?: string;
      isBamkongMember?: boolean;
      guildNickname?: string | null;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    discordId?: string;
    isBamkongMember?: boolean;
    guildNickname?: string | null;
  }
}
