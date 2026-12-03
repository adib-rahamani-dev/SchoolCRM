import type { SmsConfig } from "@/lib/db";

export interface SmsDispatchResult {
  dispatched: boolean;
  mode: "live" | "simulated";
  provider: string;
  details: string;
}

export async function dispatchParentSms(
  phone: string,
  message: string,
  config: SmsConfig
): Promise<SmsDispatchResult> {
  const apiKey = process.env.SMS_API_KEY || "";
  if (config.provider === "disabled" || !apiKey) {
    return {
      dispatched: false,
      mode: "simulated",
      provider: config.provider,
      details: "ثبت داخلی انجام شد (برای ارسال واقعی SMS_API_KEY را در .env.local تنظیم کنید).",
    };
  }

  try {
    if (config.provider === "kavenegar") {
      const url = `https://api.kavenegar.com/v1/${encodeURIComponent(
        apiKey
      )}/sms/send.json?receptor=${encodeURIComponent(
        phone
      )}&message=${encodeURIComponent(message)}`;
      const res = await fetch(url, { method: "GET" });
      return {
        dispatched: res.ok,
        mode: "live",
        provider: "kavenegar",
        details: res.ok
          ? "پیامک از طریق کاوه‌نگار ارسال شد."
          : `خطای درگاه کاوه‌نگار (${res.status})`,
      };
    }

    // Melipayamak REST endpoint
    const res = await fetch(
      "https://rest.payamak-panel.com/api/SendSMS/SendSMS",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: phone,
          from: config.senderNumber || "5000",
          text: message,
        }),
      }
    );
    return {
      dispatched: res.ok,
      mode: "live",
      provider: "melipayamak",
      details: res.ok
        ? "پیامک از طریق ملی‌پیامک ارسال شد."
        : `خطای درگاه ملی‌پیامک (${res.status})`,
    };
  } catch {
    return {
      dispatched: false,
      mode: "live",
      provider: config.provider,
      details: "خطا در اتصال به درگاه پیامک.",
    };
  }
}
