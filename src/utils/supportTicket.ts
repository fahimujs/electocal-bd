export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export const SUPPORT_TELEGRAM_USERNAME = 'Shorif_331';
export const SUPPORT_TELEGRAM_URL = `https://t.me/${SUPPORT_TELEGRAM_USERNAME}`;

export const TICKET_CATEGORIES = [
  'Electrical Load & Building Design',
  'Substation, Transformer & Busbar',
  'Cable, Voltage Drop & Conduit',
  'Circuit Breaker & Protection',
  'PFI / APFC Capacitor Bank',
  'Lighting / Lux & Ceiling Fan',
  'Motor Protection & Starter',
  'Generator Sizing & ATS',
  'Solar PV & Net Metering',
  'Earthing & Lightning Protection',
  'Electricity Bill Calculator',
  'Power & Conversions',
  'Mobile / UI / Other Issue',
] as const;

export const TICKET_LIMITS = {
  ticketCodeMin: 4,
  ticketCodeMax: 24,
  categoryMin: 2,
  categoryMax: 60,
  titleMin: 3,
  titleMax: 140,
  descriptionMin: 5,
  descriptionMax: 2000,
  contactEmailMax: 120,
  contactPhoneMax: 30,
  socialLinkMax: 300,
  adminNoteMax: 1000,
} as const;

export interface TicketDraftInput {
  category: string;
  title: string;
  description: string;
  contactEmail?: string;
  contactPhone?: string;
  socialLink?: string;
}

export interface SanitizedTicketPayload {
  ticketCode: string;
  category: string;
  title: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  socialLink: string;
  status: 'open';
  adminNote: '';
}

export interface TicketValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof TicketDraftInput, string>>;
  payload?: SanitizedTicketPayload;
}

export function isSafeExternalUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > TICKET_LIMITS.socialLinkMax) return false;
  if (!/^https?:\/\/.+/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function generateTicketCode(nowMs: number = Date.now(), randInt?: number): string {
  const suffix =
    typeof randInt === 'number'
      ? Math.abs(Math.floor(randInt)) % 10000
      : Math.floor(1000 + Math.random() * 9000);
  const timePart = (Math.floor(nowMs / 1000) % 10000).toString(36).toUpperCase().padStart(2, '0');
  const code = `EC-${timePart}${String(suffix).padStart(4, '0')}`;
  return code.slice(0, TICKET_LIMITS.ticketCodeMax);
}

export function validateTicketInput(
  input: TicketDraftInput,
  ticketCode?: string
): TicketValidationResult {
  const errors: Partial<Record<keyof TicketDraftInput, string>> = {};

  const category = (input.category || '').trim().slice(0, TICKET_LIMITS.categoryMax);
  const title = (input.title || '').trim();
  const description = (input.description || '').trim();
  const contactEmail = (input.contactEmail || '').trim();
  const contactPhone = (input.contactPhone || '').trim();
  const socialLink = (input.socialLink || '').trim();

  if (category.length < TICKET_LIMITS.categoryMin) {
    errors.category = 'Please choose a calculator or section.';
  }

  if (title.length < TICKET_LIMITS.titleMin) {
    errors.title = 'Please enter a short issue title (at least 3 characters).';
  } else if (title.length > TICKET_LIMITS.titleMax) {
    errors.title = `Title must be under ${TICKET_LIMITS.titleMax} characters.`;
  }

  if (description.length < TICKET_LIMITS.descriptionMin) {
    errors.description = 'Please describe the issue or mistake in detail.';
  } else if (description.length > TICKET_LIMITS.descriptionMax) {
    errors.description = `Description must be under ${TICKET_LIMITS.descriptionMax} characters.`;
  }

  if (contactEmail.length > 0) {
    if (contactEmail.length > TICKET_LIMITS.contactEmailMax) {
      errors.contactEmail = 'Email address is too long.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      errors.contactEmail = 'Please enter a valid email address or leave it blank.';
    }
  }

  if (contactPhone.length > TICKET_LIMITS.contactPhoneMax) {
    errors.contactPhone = 'Phone number must be under 30 characters.';
  }

  if (socialLink.length > 0 && !isSafeExternalUrl(socialLink)) {
    errors.socialLink = 'Link must start with https:// or http:// (max 300 chars).';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const finalCode = (ticketCode || generateTicketCode()).toUpperCase().replace(/[^A-Z0-9-]/g, '');

  return {
    valid: true,
    errors: {},
    payload: {
      ticketCode: finalCode.length >= TICKET_LIMITS.ticketCodeMin ? finalCode : generateTicketCode(),
      category,
      title: title.slice(0, TICKET_LIMITS.titleMax),
      description: description.slice(0, TICKET_LIMITS.descriptionMax),
      contactEmail: contactEmail.slice(0, TICKET_LIMITS.contactEmailMax),
      contactPhone: contactPhone.slice(0, TICKET_LIMITS.contactPhoneMax),
      socialLink: socialLink.slice(0, TICKET_LIMITS.socialLinkMax),
      status: 'open',
      adminNote: '',
    },
  };
}

export interface BotReply {
  text: string;
  suggestTicket?: boolean;
  suggestTelegram?: boolean;
}

export function getSupportBotReply(rawMessage: string): BotReply {
  const msg = rawMessage.trim().toLowerCase();

  if (!msg) {
    return {
      text: 'Hello! Tell me what issue or calculation mistake you noticed, or click "Submit Issue Ticket" below.',
      suggestTicket: true,
    };
  }

  if (/\b(hi|hello|hey|salam|assalam|assalamu|good morning|good evening|hlo|hlw)\b/.test(msg)) {
    return {
      text: 'Hello! Welcome to ElectroCalc BD Support. If you spot any formula mistake, wrong value, or bug on any calculator, please submit an Issue Ticket here so Mohammad Shoriful Islam can review and fix it quickly.',
      suggestTicket: true,
      suggestTelegram: true,
    };
  }

  if (/\b(telegram|tg|contact|owner|shorif|phone|whatsapp|direct)\b/.test(msg)) {
    return {
      text: `You can contact Mohammad Shoriful Islam directly on Telegram at @${SUPPORT_TELEGRAM_USERNAME}, or submit a structured Issue Ticket here so it is tracked until resolved.`,
      suggestTelegram: true,
      suggestTicket: true,
    };
  }

  if (/\b(install|app|mobile|home screen|pwa|download|offline)\b/.test(msg)) {
    return {
      text: 'To install ElectroCalc BD on your phone, tap the amber "Install" button in the top header (or "Add to Home Screen" in your browser menu). Once installed, the install prompt disappears automatically and the app works offline.',
      suggestTicket: false,
    };
  }

  if (
    /\b(bug|error|wrong|mistake|bul|bhul|somosa|problem|issue|fix|formula|calc|value|ticket|report)\b/.test(
      msg
    )
  ) {
    return {
      text: 'Thank you for catching that! Please open the "Submit Ticket" form below, pick the calculator, describe what is wrong and why, and optionally include your email, phone, or a social/screenshot link.',
      suggestTicket: true,
    };
  }

  if (/\b(thanks|thank you|thx|dhonnobad|ok|okay|great)\b/.test(msg)) {
    return {
      text: 'You are welcome! Feel free to submit a ticket anytime you spot anything we can improve.',
      suggestTicket: true,
    };
  }

  return {
    text: 'Thanks for reaching out! To make sure your feedback is logged and fixed, please submit a quick Issue Ticket with the details (and optional contact or link), or message @Shorif_331 on Telegram.',
    suggestTicket: true,
    suggestTelegram: true,
  };
}
