import NextAuth, { DefaultSession, DefaultUser, NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-logger";

// 1. Deklarasikan tipe tambahan untuk NextAuth agar TypeScript mengenali role & username
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
      username: string;
    } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    id: string;
    role: string;
    username: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: string;
    username: string;
  }
}

// 2. Konfigurasi authOptions dengan Rate Limiter & Security Logging
export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials, req) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        // Ambil identifier IP terkunci platform & target username/email untuk Dual-Key Rate Limiting (OWASP A07)
        const ip = getClientIp(req?.headers as Record<string, string | string[] | undefined>);
        const normalizedTarget = credentials.username.trim().toLowerCase();

        // Dual-Key di Redis (+ Ephemeral Cache):
        // 1. Target Account Key (`auth:target:<username/email>`) -> memblokir brute-force multi-IP ke 1 akun (maks 5x/menit)
        // 2. Client IP Key (`auth:ip:<ip>`) -> pertahanan berlapis selain Edge Middleware untuk 1 IP ke banyak akun (maks 15x/menit)
        const [targetRateCheck, ipRateCheck] = await Promise.all([
          checkRateLimit(`auth:target:${normalizedTarget}`, 5, 60 * 1000),
          checkRateLimit(`auth:ip:${ip}`, 15, 60 * 1000),
        ]);

        if (!targetRateCheck.success || !ipRateCheck.success) {
          logSecurityEvent({
            level: "SECURITY_ALERT",
            action: "AUTH_BRUTE_FORCE_BLOCKED",
            details: {
              username: normalizedTarget,
              ip: String(ip),
              blockedBy: !targetRateCheck.success ? "TARGET_ACCOUNT_KEY" : "CLIENT_IP_KEY",
            },
          });
          throw new Error("Terlalu banyak percobaan login gagal. Silakan coba lagi setelah 1 menit.");
        }

        const user = await prisma.user.findUnique({
          where: { username: credentials.username }
        });

        if (!user || !user.password) {
          logSecurityEvent({
            level: "WARN",
            action: "AUTH_FAILED_USER_NOT_FOUND",
            details: { username: credentials.username },
          });
          return null;
        }

        const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

        if (!isPasswordValid) {
          logSecurityEvent({
            level: "WARN",
            action: "AUTH_FAILED_WRONG_PASSWORD",
            userId: user.id,
            details: { username: credentials.username },
          });
          return null;
        }

        if (user.isBlocked) {
          logSecurityEvent({
            level: "SECURITY_ALERT",
            action: "AUTH_BLOCKED_USER_LOGIN_ATTEMPT",
            userId: user.id,
            details: {
              username: user.username,
              role: user.role,
              blockedReason: user.blockedReason,
            },
          });
          throw new Error(
            `Akun Anda diblokir oleh Admin${user.blockedReason ? `: ${user.blockedReason}` : " karena terindikasi manipulasi harga."}`
          );
        }

        logSecurityEvent({
          level: "INFO",
          action: "AUTH_LOGIN_SUCCESS",
          userId: user.id,
          details: { role: user.role, username: user.username },
        });

        return {
          id: user.id,
          name: user.name,
          username: user.username,
          role: user.role,
        };
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.id = user.id;
        token.username = user.username;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.role = token.role;
        session.user.id = token.id;
        session.user.username = token.username;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      // Izinkan URL relatif yang aman (hanya diawali satu '/', bukan protocol-relative '//' atau '/\')
      if (url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\")) {
        return `${baseUrl}${url}`;
      }
      try {
        const parsedUrl = new URL(url);
        // Hanya izinkan redirect jika origin tepat sama dengan baseUrl (Cegah Open Redirect)
        if (parsedUrl.origin === baseUrl) {
          return url;
        }
      } catch {
        // Abaikan URL format tidak valid
      }
      return baseUrl;
    }
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // Sesi berlaku maks 8 jam (OWASP A07)
  },
  useSecureCookies:
    process.env.NEXTAUTH_URL?.startsWith("https://") ??
    process.env.VERCEL === "1",
  cookies: {
    sessionToken: {
      name:
        (process.env.NEXTAUTH_URL?.startsWith("https://") ?? process.env.VERCEL === "1")
          ? "__Secure-next-auth.session-token"
          : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure:
          process.env.NEXTAUTH_URL?.startsWith("https://") ??
          process.env.VERCEL === "1",
      },
    },
    callbackUrl: {
      name:
        (process.env.NEXTAUTH_URL?.startsWith("https://") ?? process.env.VERCEL === "1")
          ? "__Secure-next-auth.callback-url"
          : "next-auth.callback-url",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure:
          process.env.NEXTAUTH_URL?.startsWith("https://") ??
          process.env.VERCEL === "1",
      },
    },
    csrfToken: {
      name:
        (process.env.NEXTAUTH_URL?.startsWith("https://") ?? process.env.VERCEL === "1")
          ? "__Host-next-auth.csrf-token"
          : "next-auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure:
          process.env.NEXTAUTH_URL?.startsWith("https://") ??
          process.env.VERCEL === "1",
      },
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
