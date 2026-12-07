import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-logger";
import {
  generateRegistrationTicket,
  verifyRegistrationTicket,
} from "@/lib/registration-ticket";
import {
  isValidEmail,
  isValidPhone,
  isValidPostalCode,
  isValidUsername,
  sanitizePlainText,
} from "@/lib/security-validators";

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const hashA = crypto.createHash("sha256").update(provided, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * GET: Mengambil ephemeral registration ticket bertanda tangan HMAC
 * Dipanggil saat form register dimuat di browser pengguna
 */
export async function GET() {
  const ticket = generateRegistrationTicket();
  return NextResponse.json({ ticket });
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);

    // 0. VALIDASI CONTENT-TYPE & ORIGIN (Anti-CSRF & MIME Sniffing OWASP A01/A05)
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json(
        { message: "Content-Type harus application/json." },
        { status: 415 }
      );
    }

    const origin = request.headers.get("origin");
    const host = (request.headers.get("host") || "").toLowerCase();
    const isDev = process.env.NODE_ENV !== "production";
    const isAllowedOrigin = (() => {
      if (!origin) return true;
      try {
        const parsed = new URL(origin);
        if (host && parsed.host.toLowerCase() === host) return true;
        if (process.env.NEXTAUTH_URL) {
          const expected = new URL(process.env.NEXTAUTH_URL);
          if (parsed.origin === expected.origin) return true;
        }
        if (
          isDev &&
          (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
        ) {
          return true;
        }
        return false;
      } catch {
        return false;
      }
    })();

    if (!isAllowedOrigin) {
      logSecurityEvent({
        level: "SECURITY_ALERT",
        action: "CROSS_ORIGIN_REGISTER_BLOCKED",
        ip: clientIp,
        details: { origin, host },
      });
      return NextResponse.json({ message: "Origin permintaan tidak diizinkan." }, { status: 403 });
    }

    const body = await request.json();

    const {
      name,
      email,
      username,
      password,
      role,
      adminCode,
      phoneNumber,
      street,
      city,
      province,
      postalCode,
      faxNumber, // 1. Honeypot Field (harus selalu kosong untuk manusia)
      regTicket, // 2. Ephemeral Session Ticket + Time-check
    } = body;

    // 1. UJI HONEYPOT: Jika field faxNumber terisi, request dipastikan berasal dari automated bot
    if (faxNumber && typeof faxNumber === "string" && faxNumber.trim().length > 0) {
      logSecurityEvent({
        level: "SECURITY_ALERT",
        action: "HONEYPOT_TRIGGERED",
        ip: clientIp,
        details: { field: "faxNumber", honeypotValue: faxNumber.slice(0, 50) },
      });
      return NextResponse.json(
        { message: "Terjadi kesalahan saat memproses data pendaftaran." },
        { status: 400 }
      );
    }

    // 2. UJI EPHEMERAL TICKET & WAKTU PENGISIAN WAJAR (Minimum 3 detik, Maksimal 2 jam)
    const ticketCheck = verifyRegistrationTicket(regTicket, 3000, 2 * 60 * 60 * 1000);
    if (!ticketCheck.valid) {
      logSecurityEvent({
        level: "WARN",
        action: `REGISTRATION_TICKET_${ticketCheck.reason}`,
        ip: clientIp,
        details: { reason: ticketCheck.reason, elapsedMs: ticketCheck.elapsedMs },
      });
      return NextResponse.json(
        { message: ticketCheck.message || "Validasi formulir pendaftaran gagal." },
        { status: 400 }
      );
    }

    // 3. RATE LIMITING BERLAPIS (NAT-FRIENDLY)
    // a. Limit per Registration Ticket: Maksimal 3 kali submit per tiket sesi form
    const ticketRate = await checkRateLimit(`reg_ticket_${ticketCheck.ticketId}`, 3, 60 * 1000);
    if (!ticketRate.success) {
      return rateLimitResponse("Terlalu banyak percobaan pada formulir ini. Silakan muat ulang halaman.");
    }

    // b. Limit per Target Email (jika diisi)
    if (email && typeof email === "string") {
      const emailRate = await checkRateLimit(`reg_email_${email.toLowerCase().trim()}`, 2, 60 * 1000);
      if (!emailRate.success) {
        return rateLimitResponse("Terlalu banyak permintaan untuk alamat email ini. Tunggu 1 menit.");
      }
    }

    // c. Limit per IP yang lebih ramah NAT (30 pendaftaran per 5 menit)
    // Karena bot sudah difilter oleh Honeypot & Time-check, kuota IP diperluas agar aman untuk banyak orang di balik NAT/WiFi kantor
    const ipRate = await checkRateLimit(`register_ip_${clientIp}`, 30, 5 * 60 * 1000);
    if (!ipRate.success) {
      logSecurityEvent({
        level: "WARN",
        action: "REGISTER_IP_RATE_LIMIT_EXCEEDED",
        ip: clientIp,
        details: { endpoint: "/api/register" },
      });
      return rateLimitResponse("Batas pendaftaran dari jaringan ini tercapai. Silakan coba lagi nanti.");
    }

    if (!name || !email || !username || !password || !role) {
      return NextResponse.json({ message: "Semua data akun wajib diisi." }, { status: 400 });
    }

    const cleanName = sanitizePlainText(name, 80);
    const cleanUsername = typeof username === "string" ? username.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPhone = sanitizePlainText(phoneNumber, 20);
    const cleanStreet = sanitizePlainText(street, 200);
    const cleanCity = sanitizePlainText(city, 80);
    const cleanProvince = sanitizePlainText(province, 80);
    const cleanPostalCode = sanitizePlainText(postalCode, 10);

    if (cleanName.length < 2) {
      return NextResponse.json({ message: "Nama lengkap minimal 2 karakter valid." }, { status: 400 });
    }

    if (!isValidUsername(cleanUsername)) {
      return NextResponse.json(
        { message: "Username harus 3-32 karakter (hanya huruf, angka, titik, garis bawah, atau tanda hubung)." },
        { status: 400 }
      );
    }

    // Izinkan pendaftaran untuk peran yang didukung; role ADMIN wajib menyertakan kode otorisasi server (OWASP A01)
    const ALLOWED_REGISTER_ROLES = ["PETANI", "HUB", "RESTAURANT", "PEMBELI", "ADMIN"];
    if (!ALLOWED_REGISTER_ROLES.includes(role)) {
      logSecurityEvent({
        level: "SECURITY_ALERT",
        action: "INVALID_REGISTER_ROLE_ATTEMPT",
        ip: clientIp,
        details: { attemptedRole: role, username: cleanUsername, email: cleanEmail },
      });
      return NextResponse.json(
        { message: "Pilihan peran (role) pendaftaran tidak valid." },
        { status: 400 }
      );
    }

    if (role === "ADMIN") {
      const expectedAdminSecret = process.env.ADMIN_REGISTER_SECRET?.trim();
      if (!expectedAdminSecret) {
        logSecurityEvent({
          level: "SECURITY_ALERT",
          action: "ADMIN_REGISTER_SECRET_MISSING",
          ip: clientIp,
          details: { username: cleanUsername, email: cleanEmail },
        });
        return NextResponse.json(
          { message: "Pendaftaran Admin belum diaktifkan (ADMIN_REGISTER_SECRET belum dikonfigurasi di server)." },
          { status: 403 }
        );
      }

      const providedCode = typeof adminCode === "string" ? adminCode.trim() : "";
      if (!providedCode || !timingSafeSecretMatch(providedCode, expectedAdminSecret)) {
        logSecurityEvent({
          level: "SECURITY_ALERT",
          action: "ADMIN_PRIVILEGE_ESCALATION_ATTEMPT",
          ip: clientIp,
          details: { username: cleanUsername, email: cleanEmail },
        });
        return NextResponse.json(
          { message: "Kode Otorisasi Admin tidak valid." },
          { status: 403 }
        );
      }
    }

    if (!isValidEmail(cleanEmail)) {
      return NextResponse.json({ message: "Format email tidak valid." }, { status: 400 });
    }

    if (cleanPhone && !isValidPhone(cleanPhone)) {
      return NextResponse.json({ message: "Format nomor telepon / WhatsApp tidak valid." }, { status: 400 });
    }

    if (cleanPostalCode && !isValidPostalCode(cleanPostalCode)) {
      return NextResponse.json({ message: "Kode pos harus berupa 4-10 digit angka." }, { status: 400 });
    }

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,128}$/;
    if (typeof password !== "string" || !passwordRegex.test(password)) {
      return NextResponse.json(
        {
          message:
            "Password harus 8-128 karakter dan kombinasi huruf besar, kecil, angka, serta simbol khusus.",
        },
        { status: 400 }
      );
    }

    // Cek apakah username sudah dipakai
    const existingUser = await prisma.user.findUnique({
      where: { username: cleanUsername },
    });

    if (existingUser) {
      return NextResponse.json({ message: "Username sudah terdaftar." }, { status: 400 });
    }

    // Cek apakah email sudah dipakai
    const existingEmail = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existingEmail) {
      return NextResponse.json({ message: "Alamat email sudah digunakan." }, { status: 400 });
    }

    // Hash password sebelum disimpan
    const hashedPassword = await bcrypt.hash(password, 10);

    // Simpan data User menggunakan field yang sudah disanitasi (Anti-Mass Assignment)
    const newUser = await prisma.user.create({
      data: {
        name: cleanName,
        email: cleanEmail,
        username: cleanUsername,
        password: hashedPassword,
        role,
      },
    });

    // Jika data alamat diisi, buat entitas Address primer
    if (cleanStreet && cleanCity) {
      const defaultLabel =
        role === "RESTAURANT"
          ? "Dapur Utama"
          : role === "HUB"
          ? "Gudang Hub"
          : role === "PEMBELI"
          ? "Alamat Pengantaran"
          : role === "ADMIN"
          ? "Kantor Admin"
          : "Lokasi Lahan Tani";

      await prisma.address.create({
        data: {
          label: defaultLabel,
          recipientName: cleanName,
          phoneNumber: cleanPhone || "081234567890",
          street: cleanStreet,
          city: cleanCity,
          province: cleanProvince || "DKI Jakarta",
          postalCode: cleanPostalCode || null,
          isPrimary: true,
          userId: newUser.id,
        },
      });
    }

    return NextResponse.json({ message: "Registrasi akun berhasil!" }, { status: 201 });
  } catch (error) {
    console.error("Error register:", error);
    return NextResponse.json({ message: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}
